//! Direct-play decision for Slice 1 (transcode comes later).

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PlaybackMode {
    DirectPlay,
    Unavailable,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlaybackPlan {
    pub mode: PlaybackMode,
    pub url_path: Option<String>,
    pub reason: Option<String>,
}

pub fn decide_direct_play(file_exists: bool, media_id: &str) -> PlaybackPlan {
    if file_exists {
        PlaybackPlan {
            mode: PlaybackMode::DirectPlay,
            url_path: Some(format!("/stream/{media_id}")),
            reason: None,
        }
    } else {
        PlaybackPlan {
            mode: PlaybackMode::Unavailable,
            url_path: None,
            reason: Some("file_not_found".to_string()),
        }
    }
}
