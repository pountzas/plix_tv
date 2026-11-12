use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum DeviceEvent {
    Play {
        #[serde(rename = "sessionId")]
        session_id: String,
        url: String,
        #[serde(rename = "startPositionMs")]
        start_position_ms: u64,
    },
    Pause,
    Resume,
    Seek {
        #[serde(rename = "positionMs")]
        position_ms: u64,
    },
    Stop {
        #[serde(rename = "sessionId")]
        session_id: String,
    },
}
