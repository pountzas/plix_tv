use media_core::{ClientCapabilities, HwAccel};
use serde::{Deserialize, Serialize};

/// Wire format shared by playback sessions and stored device reports.
#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ClientCapabilitiesBody {
    #[serde(default)]
    video: Vec<String>,
    #[serde(default)]
    audio: Vec<String>,
    #[serde(default)]
    containers: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    max_width: Option<u32>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    hdr: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    hw_accel: Option<String>,
}

impl ClientCapabilitiesBody {
    pub(crate) fn is_complete(&self) -> bool {
        !self.video.is_empty() && !self.audio.is_empty() && !self.containers.is_empty()
    }

    pub(crate) fn to_json(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string(self)
    }
}

impl From<ClientCapabilitiesBody> for ClientCapabilities {
    fn from(dto: ClientCapabilitiesBody) -> Self {
        Self {
            video: dto.video,
            audio: dto.audio,
            containers: dto.containers,
            max_width: dto.max_width,
            hdr: dto.hdr,
            hw_accel: {
                let _ignored = dto.hw_accel;
                HwAccel::None
            },
        }
    }
}
