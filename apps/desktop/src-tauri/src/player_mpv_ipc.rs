use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MpvTrack {
    pub id: i64,
    pub title: String,
    pub language: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum MpvPlayerEvent {
    TimePos {
        #[serde(rename = "positionMs")]
        position_ms: u64,
    },
    Duration {
        #[serde(rename = "durationMs")]
        duration_ms: u64,
    },
    Pause {
        paused: bool,
    },
    TrackList {
        audio: Vec<MpvTrack>,
        subtitles: Vec<MpvTrack>,
    },
    AudioId {
        id: i64,
    },
    SubtitleId {
        id: Option<i64>,
    },
}

#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // mpv IPC emits playback time as JSON `f64` seconds.
fn seconds_to_millis(seconds: f64) -> u64 {
    (seconds.max(0.0) * 1000.0).round() as u64
}

pub fn parse_mpv_ipc_event_line(line: &str) -> Option<MpvPlayerEvent> {
    let value: Value = serde_json::from_str(line).ok()?;
    if value.get("event")?.as_str()? != "property-change" {
        return None;
    }
    let name = value.get("name")?.as_str()?;
    let data = value.get("data")?;
    match name {
        "time-pos" => {
            let seconds = data.as_f64()?;
            Some(MpvPlayerEvent::TimePos {
                position_ms: seconds_to_millis(seconds),
            })
        }
        "duration" => {
            let seconds = data.as_f64()?;
            Some(MpvPlayerEvent::Duration {
                duration_ms: seconds_to_millis(seconds),
            })
        }
        "pause" => Some(MpvPlayerEvent::Pause {
            paused: data.as_bool()?,
        }),
        "track-list" => {
            let (audio, subtitles) = tracks_from_list(data);
            Some(MpvPlayerEvent::TrackList { audio, subtitles })
        }
        "aid" => Some(MpvPlayerEvent::AudioId { id: data.as_i64()? }),
        "sid" => Some(MpvPlayerEvent::SubtitleId {
            id: parse_subtitle_id(data),
        }),
        _ => None,
    }
}

pub fn observe_property_commands() -> Vec<serde_json::Value> {
    [
        (1, "time-pos"),
        (2, "duration"),
        (3, "pause"),
        (4, "track-list"),
        (5, "aid"),
        (6, "sid"),
    ]
    .into_iter()
    .map(|(id, name)| {
        serde_json::Value::Array(vec![
            serde_json::Value::from("observe_property"),
            serde_json::Value::from(id),
            serde_json::Value::from(name),
        ])
    })
    .collect()
}

fn parse_subtitle_id(data: &Value) -> Option<i64> {
    if let Some(id) = data.as_i64() {
        return if id <= 0 { None } else { Some(id) };
    }
    if data.as_str() == Some("no") {
        return None;
    }
    None
}

fn tracks_from_list(data: &Value) -> (Vec<MpvTrack>, Vec<MpvTrack>) {
    let Some(items) = data.as_array() else {
        return (Vec::new(), Vec::new());
    };
    let mut audio = Vec::new();
    let mut subtitles = Vec::new();
    for item in items {
        let Some(track_type) = item.get("type").and_then(Value::as_str) else {
            continue;
        };
        let Some(track) = parse_track(item) else {
            continue;
        };
        match track_type {
            "audio" => audio.push(track),
            "sub" => subtitles.push(track),
            _ => {}
        }
    }
    (audio, subtitles)
}

fn parse_track(item: &Value) -> Option<MpvTrack> {
    let id = item.get("id")?.as_i64()?;
    let title = item
        .get("title")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let language = item.get("lang").and_then(Value::as_str).map(str::to_string);
    Some(MpvTrack {
        id,
        title,
        language,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_time_pos_property_change() {
        let event = parse_mpv_ipc_event_line(
            r#"{"event":"property-change","id":1,"name":"time-pos","data":90.5}"#,
        );
        assert_eq!(
            event,
            Some(MpvPlayerEvent::TimePos {
                position_ms: 90_500
            })
        );
    }

    #[test]
    fn parse_pause_and_duration_changes() {
        let pause = parse_mpv_ipc_event_line(
            r#"{"event":"property-change","id":3,"name":"pause","data":true}"#,
        );
        assert_eq!(pause, Some(MpvPlayerEvent::Pause { paused: true }));

        let duration = parse_mpv_ipc_event_line(
            r#"{"event":"property-change","id":2,"name":"duration","data":6120}"#,
        );
        assert_eq!(
            duration,
            Some(MpvPlayerEvent::Duration {
                duration_ms: 6_120_000
            })
        );
    }

    #[test]
    fn parse_track_list_splits_audio_and_subtitles() {
        let line = r#"{"event":"property-change","id":4,"name":"track-list","data":[
          {"type":"video","id":1,"title":"h264"},
          {"type":"audio","id":2,"title":"English","lang":"eng"},
          {"type":"sub","id":3,"title":"English CC","lang":"eng"}
        ]}"#;
        let event = parse_mpv_ipc_event_line(line);
        assert_eq!(
            event,
            Some(MpvPlayerEvent::TrackList {
                audio: vec![MpvTrack {
                    id: 2,
                    title: "English".into(),
                    language: Some("eng".into()),
                }],
                subtitles: vec![MpvTrack {
                    id: 3,
                    title: "English CC".into(),
                    language: Some("eng".into()),
                }],
            })
        );
    }

    #[test]
    fn parse_sid_no_means_subtitles_off() {
        let event = parse_mpv_ipc_event_line(
            r#"{"event":"property-change","id":6,"name":"sid","data":"no"}"#,
        );
        assert_eq!(event, Some(MpvPlayerEvent::SubtitleId { id: None }));
    }

    #[test]
    fn observe_property_commands_cover_playback_fields() {
        let commands = observe_property_commands();
        assert_eq!(commands.len(), 6);
        assert!(commands
            .iter()
            .any(|command| command == &serde_json::json!(["observe_property", 1, "time-pos"])));
    }
}
