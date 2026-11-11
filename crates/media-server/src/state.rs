use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use media_core::{
    AudioStream, PairingPin, Probe, ProbeError, ProbeResult, VideoStream,
};
use sqlx::SqlitePool;

use crate::hub::DeviceHub;
use crate::transcode::{FakeFfmpeg, Ffmpeg, FfmpegSession};
use crate::ServerConfig;

/// Session id → target device id. `None` means the session was local (no TV to command).
pub type SessionTargets = Arc<Mutex<HashMap<String, Option<String>>>>;

pub struct HlsJob {
    pub out_dir: PathBuf,
    pub ffmpeg_session: FfmpegSession,
}

pub type HlsJobs = Arc<Mutex<HashMap<String, HlsJob>>>;

#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    pub lan_enabled: bool,
    pub pairing_pin: Arc<Mutex<Option<PairingPin>>>,
    pub hub: DeviceHub,
    pub sessions: SessionTargets,
    pub probe: Arc<dyn Probe + Send + Sync>,
    pub ffmpeg: Arc<dyn Ffmpeg>,
    pub hls_jobs: HlsJobs,
}

impl AppState {
    pub fn new(pool: SqlitePool) -> Self {
        Self {
            pool,
            lan_enabled: false,
            pairing_pin: Arc::new(Mutex::new(None)),
            hub: DeviceHub::new(),
            sessions: Arc::new(Mutex::new(HashMap::new())),
            probe: Arc::new(DefaultFileProbe),
            ffmpeg: Arc::new(FakeFfmpeg::new()),
            hls_jobs: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn from_config(pool: SqlitePool, cfg: &ServerConfig) -> Self {
        Self {
            pool,
            lan_enabled: cfg.lan_enabled,
            pairing_pin: Arc::new(Mutex::new(None)),
            hub: DeviceHub::new(),
            sessions: Arc::new(Mutex::new(HashMap::new())),
            probe: Arc::new(DefaultFileProbe),
            ffmpeg: Arc::new(FakeFfmpeg::new()),
            hls_jobs: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

/// Stand-in until a real ffprobe runner exists. Returns h264/aac/mp4 and does not read the file.
struct DefaultFileProbe;

impl Probe for DefaultFileProbe {
    fn probe(&self, _path: &Path) -> Result<ProbeResult, ProbeError> {
        Ok(ProbeResult {
            container: "mp4".to_string(),
            duration_ms: None,
            video: vec![VideoStream {
                index: 0,
                codec: "h264".to_string(),
                width: None,
                height: None,
            }],
            audio: vec![AudioStream {
                index: 1,
                codec: "aac".to_string(),
                language: None,
            }],
            subtitles: Vec::new(),
        })
    }
}
