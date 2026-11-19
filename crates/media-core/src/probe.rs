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
    pub channels: Option<u32>,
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
struct FfprobeFormat {
    format_name: String,
}

#[derive(Debug, Deserialize)]
struct FfprobeJson {
    streams: Vec<FfprobeStream>,
    #[serde(default)]
    format: Option<FfprobeFormat>,
}

fn container_from_format_name(name: &str) -> String {
    let parts: Vec<&str> = name.split(',').collect();
    if parts.contains(&"mp4") || parts.contains(&"mov") {
        return "mp4".to_string();
    }
    if parts.contains(&"matroska") {
        return "mkv".to_string();
    }
    if parts.contains(&"webm") {
        return "webm".to_string();
    }
    parts.first().copied().unwrap_or("").to_string()
}

#[derive(Debug, Default, Deserialize)]
struct FfprobeDisposition {
    #[serde(default)]
    attached_pic: u8,
}

#[derive(Debug, Deserialize)]
struct FfprobeStream {
    index: u32,
    codec_type: String,
    codec_name: String,
    #[serde(default)]
    disposition: FfprobeDisposition,
    #[serde(default)]
    channels: Option<u32>,
}

pub fn probe_result_from_ffprobe_json(json: &str) -> Result<ProbeResult, ProbeError> {
    let parsed: FfprobeJson = serde_json::from_str(json).map_err(|e| ProbeError::InvalidJson(e.to_string()))?;

    let mut video = Vec::new();
    let mut audio = Vec::new();
    let mut subtitles = Vec::new();

    for stream in parsed.streams {
        match stream.codec_type.as_str() {
            "video" if stream.disposition.attached_pic == 1 => {}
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
                channels: stream.channels,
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
        container: parsed
            .format
            .as_ref()
            .map(|format| container_from_format_name(&format.format_name))
            .unwrap_or_default(),
        duration_ms: None,
        video,
        audio,
        subtitles,
    })
}
