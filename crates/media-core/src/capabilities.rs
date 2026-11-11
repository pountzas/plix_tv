#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum HwAccel {
    #[default]
    None,
    Nvenc,
    Qsv,
}

impl HwAccel {
    pub fn from_client_value(value: Option<&str>) -> Self {
        match value {
            Some("nvenc") => Self::Nvenc,
            Some("qsv") => Self::Qsv,
            Some("none") | None => Self::None,
            Some(_) => Self::None,
        }
    }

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
