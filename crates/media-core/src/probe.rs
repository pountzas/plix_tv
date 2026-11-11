use std::path::Path;

use serde::Deserialize;
use thiserror::Error;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProbeResult {
    pub container: String,
    pub duration_ms: Option<u64>,
    pub video: Vec<VideoStream>,
    pub audio: Vec<AudioStream>,
    pub subtitles: Vec<SubtitleStream>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VideoStream {
    pub index: u32,
    pub codec: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AudioStream {
    pub index: u32,
    pub codec: String,
    pub language: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SubtitleStream {
    pub index: u32,
    pub codec: String,
    pub language: Option<String>,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum ProbeError {
    #[error("invalid ffprobe json: {0}")]
    InvalidJson(String),
    #[error("ffprobe failed: {0}")]
    Ffprobe(String),
}

pub trait Probe {
    fn probe(&self, path: &Path) -> Result<ProbeResult, ProbeError>;
}

#[derive(Debug, Clone)]
pub struct FakeProbe {
    result: ProbeResult,
}

impl FakeProbe {
    pub fn new(result: ProbeResult) -> Self {
        Self { result }
    }
}

impl Probe for FakeProbe {
    fn probe(&self, _path: &Path) -> Result<ProbeResult, ProbeError> {
        Ok(self.result.clone())
    }
}

#[derive(Debug, Deserialize)]
struct FfprobeJson {
    streams: Vec<FfprobeStream>,
}

#[derive(Debug, Deserialize)]
struct FfprobeStream {
    index: u32,
    codec_type: String,
    codec_name: String,
}

pub fn probe_result_from_ffprobe_json(json: &str) -> Result<ProbeResult, ProbeError> {
    let parsed: FfprobeJson = serde_json::from_str(json).map_err(|e| ProbeError::InvalidJson(e.to_string()))?;

    let mut video = Vec::new();
    let mut audio = Vec::new();
    let mut subtitles = Vec::new();

    for stream in parsed.streams {
        match stream.codec_type.as_str() {
            "video" => video.push(VideoStream {
                index: stream.index,
                codec: stream.codec_name,
                width: None,
                height: None,
            }),
            "audio" => audio.push(AudioStream {
                index: stream.index,
                codec: stream.codec_name,
                language: None,
            }),
            "subtitle" => subtitles.push(SubtitleStream {
                index: stream.index,
                codec: stream.codec_name,
                language: None,
            }),
            _ => {}
        }
    }

    Ok(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video,
        audio,
        subtitles,
    })
}
