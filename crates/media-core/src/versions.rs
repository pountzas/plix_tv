//! Default media-file version selection for multi-file titles.

use crate::capabilities::ClientCapabilities;
use crate::playback::{decide, PlaybackMode};
use crate::probe::ProbeResult;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VersionCandidate {
    pub file_id: String,
    pub max_height: Option<u32>,
    pub probe: Option<ProbeResult>,
}

/// Highest direct-play height for `caps`, else highest height overall.
#[must_use]
pub fn pick_default_media_file_id(
    candidates: &[VersionCandidate],
    caps: Option<&ClientCapabilities>,
) -> Option<String> {
    if candidates.is_empty() {
        return None;
    }
    let Some(caps) = caps else {
        return candidates
            .iter()
            .max_by_key(|c| c.max_height.unwrap_or(0))
            .map(|c| c.file_id.clone());
    };

    let direct_play: Vec<&VersionCandidate> = candidates
        .iter()
        .filter(|c| {
            c.probe.as_ref().is_some_and(|probe| {
                matches!(
                    decide(probe, caps, &c.file_id).mode,
                    PlaybackMode::DirectPlay
                )
            })
        })
        .collect();

    let pick_from: Vec<&VersionCandidate> = if direct_play.is_empty() {
        candidates.iter().collect()
    } else {
        direct_play
    };

    pick_from
        .into_iter()
        .max_by_key(|c| c.max_height.unwrap_or(0))
        .map(|c| c.file_id.clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::probe::{AudioStream, ProbeResult, VideoStream};

    fn candidate(id: &str, height: u32, codec: &str) -> VersionCandidate {
        VersionCandidate {
            file_id: id.to_string(),
            max_height: Some(height),
            probe: Some(ProbeResult {
                container: "mkv".into(),
                duration_ms: None,
                video: vec![VideoStream {
                    index: 0,
                    codec: codec.into(),
                    width: None,
                    height: Some(height),
                }],
                audio: vec![AudioStream {
                    index: 1,
                    codec: "aac".into(),
                    language: None,
                    channels: Some(2),
                }],
                subtitles: vec![],
            }),
        }
    }

    #[test]
    fn without_caps_picks_tallest() {
        let low = VersionCandidate {
            file_id: "low".into(),
            max_height: Some(1080),
            probe: None,
        };
        let high = VersionCandidate {
            file_id: "high".into(),
            max_height: Some(2160),
            probe: None,
        };
        assert_eq!(
            pick_default_media_file_id(&[low, high], None),
            Some("high".into())
        );
    }

    #[test]
    fn with_caps_prefers_direct_play_height() {
        let caps = ClientCapabilities {
            containers: vec!["mkv".into()],
            video: vec!["h264".into()],
            audio: vec!["aac".into()],
            hw_accel: crate::HwAccel::None,
            hdr: vec![],
            max_width: None,
        };
        let hd = candidate("hd", 1080, "h264");
        let uhd = candidate("uhd", 2160, "hevc");
        assert_eq!(
            pick_default_media_file_id(&[uhd, hd], Some(&caps)),
            Some("hd".into())
        );
    }
}
