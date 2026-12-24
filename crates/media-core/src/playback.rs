//! Playback decision: direct play, remux, transcode, or unavailable.

use crate::capabilities::{ClientCapabilities, HwAccel};
use crate::probe::ProbeResult;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PlaybackMode {
    DirectPlay,
    Remux,
    Transcode,
    Unavailable,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlaybackPlan {
    pub mode: PlaybackMode,
    pub url_path: Option<String>,
    pub reason: Option<String>,
    pub video_encoder: Option<String>,
    pub hw_accel: HwAccel,
    pub video_height: Option<u32>,
}

fn caps_list_contains(list: &[String], value: &str) -> bool {
    list.iter().any(|entry| entry == value)
}

#[must_use]
pub fn primary_video_height(file: &ProbeResult) -> Option<u32> {
    file.video.first().and_then(|stream| stream.height)
}

#[must_use]
pub fn decide(file: &ProbeResult, caps: &ClientCapabilities, media_id: &str) -> PlaybackPlan {
    let video_height = primary_video_height(file);
    if caps.video.is_empty() {
        return PlaybackPlan {
            mode: PlaybackMode::Unavailable,
            url_path: None,
            reason: Some("no_video_codec".to_string()),
            video_encoder: None,
            hw_accel: HwAccel::None,
            video_height,
        };
    }

    let audio_codec = file
        .audio
        .first()
        .map_or("", |stream| stream.codec.as_str());
    let audio_ok = file.audio.is_empty() || caps_list_contains(&caps.audio, audio_codec);
    let container_ok = caps_list_contains(&caps.containers, &file.container);

    // No video stream is not an unsupported video codec. Transcode always
    // attaches a video encoder, so unsupported audio-only stays unavailable.
    if file.video.is_empty() && !file.audio.is_empty() {
        if audio_ok && container_ok {
            return PlaybackPlan {
                mode: PlaybackMode::DirectPlay,
                url_path: Some(format!("/stream/{}", encode_path_segment(media_id))),
                reason: None,
                video_encoder: None,
                hw_accel: HwAccel::None,
                video_height: None,
            };
        }
        if audio_ok {
            return PlaybackPlan {
                mode: PlaybackMode::Remux,
                url_path: None,
                reason: None,
                video_encoder: None,
                hw_accel: HwAccel::None,
                video_height: None,
            };
        }
        return PlaybackPlan {
            mode: PlaybackMode::Unavailable,
            url_path: None,
            reason: Some("audio_codec_unsupported".to_string()),
            video_encoder: None,
            hw_accel: HwAccel::None,
            video_height: None,
        };
    }

    let video_codec = file
        .video
        .first()
        .map_or("", |stream| stream.codec.as_str());
    let video_ok = caps_list_contains(&caps.video, video_codec);

    if video_ok && audio_ok && container_ok {
        return PlaybackPlan {
            mode: PlaybackMode::DirectPlay,
            url_path: Some(format!("/stream/{}", encode_path_segment(media_id))),
            reason: None,
            video_encoder: None,
            hw_accel: HwAccel::None,
            video_height,
        };
    }

    if !video_ok {
        return transcode_plan(caps.hw_accel, video_height);
    }

    if video_ok && audio_ok && !container_ok {
        return PlaybackPlan {
            mode: PlaybackMode::Remux,
            url_path: None,
            reason: None,
            video_encoder: None,
            hw_accel: HwAccel::None,
            video_height,
        };
    }

    transcode_plan(caps.hw_accel, video_height)
}

fn transcode_plan(hw_accel: HwAccel, video_height: Option<u32>) -> PlaybackPlan {
    PlaybackPlan {
        mode: PlaybackMode::Transcode,
        url_path: None,
        reason: None,
        video_encoder: Some(hw_accel.video_encoder().to_string()),
        hw_accel,
        video_height,
    }
}

#[must_use]
pub fn encode_path_segment(id: &str) -> String {
    use std::fmt::Write;
    let mut out = String::new();
    for byte in id.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            _ => {
                let _ = write!(out, "%{byte:02X}");
            }
        }
    }
    out
}

#[must_use]
pub fn decide_direct_play(file_exists: bool, media_id: &str) -> PlaybackPlan {
    if file_exists {
        PlaybackPlan {
            mode: PlaybackMode::DirectPlay,
            url_path: Some(format!("/stream/{}", encode_path_segment(media_id))),
            reason: None,
            video_encoder: None,
            hw_accel: HwAccel::None,
            video_height: None,
        }
    } else {
        PlaybackPlan {
            mode: PlaybackMode::Unavailable,
            url_path: None,
            reason: Some("file_not_found".to_string()),
            video_encoder: None,
            hw_accel: HwAccel::None,
            video_height: None,
        }
    }
}
