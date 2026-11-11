#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ClientCapabilities {
    pub video: Vec<String>,
    pub audio: Vec<String>,
    pub containers: Vec<String>,
    pub max_width: Option<u32>,
    pub hdr: Vec<String>,
}
