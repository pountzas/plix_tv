#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum HwAccel {
    #[default]
    None,
    Nvenc,
    Qsv,
}

impl HwAccel {
    #[must_use]
    #[allow(clippy::match_same_arms)] // Unknown client values fall back to None like explicit "none".
    pub fn from_client_value(value: Option<&str>) -> Self {
        match value {
            Some("nvenc") => Self::Nvenc,
            Some("qsv") => Self::Qsv,
            Some("none") | None => Self::None,
            Some(_) => Self::None,
        }
    }

    #[must_use]
    pub fn resolve(self, installed: &std::collections::HashSet<String>) -> Self {
        match self {
            Self::Nvenc if installed.contains("h264_nvenc") => Self::Nvenc,
            Self::Qsv if installed.contains("h264_qsv") => Self::Qsv,
            Self::Nvenc | Self::Qsv | Self::None => Self::None,
        }
    }

    #[must_use]
    pub fn video_encoder(self) -> &'static str {
        match self {
            Self::None => "libx264",
            Self::Nvenc => "h264_nvenc",
            Self::Qsv => "h264_qsv",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct ClientCapabilities {
    pub video: Vec<String>,
    pub audio: Vec<String>,
    pub containers: Vec<String>,
    pub max_width: Option<u32>,
    pub hdr: Vec<String>,
    pub hw_accel: HwAccel,
}
