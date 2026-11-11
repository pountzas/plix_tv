use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use media_core::{probe_result_from_ffprobe_json, HwAccel, PairingPin, Probe, ProbeError};
use sqlx::SqlitePool;

use crate::hub::DeviceHub;
use crate::poster_cache::PosterCache;
use crate::transcode::{CommandFfmpeg, Ffmpeg, FfmpegSession};
use crate::ServerConfig;

/// Session id → target device id. `None` means the session was local (no TV to command).
pub type SessionTargets = Arc<Mutex<HashMap<String, Option<String>>>>;

/// Live playback position reported by the device that owns the session.
pub type SessionPositions = Arc<Mutex<HashMap<String, u64>>>;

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
    pub session_positions: SessionPositions,
    pub probe: Arc<dyn Probe + Send + Sync>,
    pub ffmpeg: Arc<dyn Ffmpeg>,
    pub hls_jobs: HlsJobs,
    pub posters: PosterCache,
    pub hw_accel: HwAccel,
}

impl AppState {
    pub fn new(pool: SqlitePool) -> Self {
        Self {
            pool,
            lan_enabled: false,
            pairing_pin: Arc::new(Mutex::new(None)),
            hub: DeviceHub::new(),
            sessions: Arc::new(Mutex::new(HashMap::new())),
            session_positions: Arc::new(Mutex::new(HashMap::new())),
            probe: Arc::new(DefaultFileProbe::production()),
            ffmpeg: Arc::new(CommandFfmpeg::new()),
            hls_jobs: Arc::new(Mutex::new(HashMap::new())),
            posters: PosterCache::new(),
            hw_accel: HwAccel::None,
        }
    }

    pub fn from_config(pool: SqlitePool, cfg: &ServerConfig) -> Self {
        Self {
            pool,
            lan_enabled: cfg.lan_enabled,
            pairing_pin: Arc::new(Mutex::new(None)),
            hub: DeviceHub::new(),
            sessions: Arc::new(Mutex::new(HashMap::new())),
            session_positions: Arc::new(Mutex::new(HashMap::new())),
            probe: Arc::new(DefaultFileProbe::production()),
            ffmpeg: Arc::new(CommandFfmpeg::new()),
            hls_jobs: Arc::new(Mutex::new(HashMap::new())),
            posters: PosterCache::new(),
            hw_accel: crate::tools::server_hw_accel(),
        }
    }
}

trait FfprobeRunner: Send + Sync {
    fn stdout(&self, path: &Path) -> Result<String, ProbeError>;
}

struct CommandFfprobe;

impl FfprobeRunner for CommandFfprobe {
    fn stdout(&self, path: &Path) -> Result<String, ProbeError> {
        let ffprobe = crate::resolve_tool("ffprobe", crate::bundled_dir().as_deref());
        let output = std::process::Command::new(ffprobe)
            .args([
                "-v",
                "error",
                "-print_format",
                "json",
                "-show_format",
                "-show_streams",
            ])
            .arg(path)
            .output()
            .map_err(|err| ProbeError::Ffprobe(err.to_string()))?;
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(ProbeError::Ffprobe(stderr.trim().to_string()));
        }
        String::from_utf8(output.stdout).map_err(|err| ProbeError::Ffprobe(err.to_string()))
    }
}

struct DefaultFileProbe<R> {
    runner: R,
}

impl DefaultFileProbe<CommandFfprobe> {
    fn production() -> Self {
        Self {
            runner: CommandFfprobe,
        }
    }
}

impl<R: FfprobeRunner> DefaultFileProbe<R> {
    #[cfg(test)]
    fn new(runner: R) -> Self {
        Self { runner }
    }
}

impl<R: FfprobeRunner> Probe for DefaultFileProbe<R> {
    fn probe(&self, path: &Path) -> Result<media_core::ProbeResult, ProbeError> {
        let stdout = self.runner.stdout(path)?;
        probe_result_from_ffprobe_json(&stdout)
    }
}

#[cfg(test)]
mod tests {
    use super::{DefaultFileProbe, FfprobeRunner};
    use media_core::Probe;
    use std::path::Path;

    const HEVC_STDOUT: &str = r#"{"streams":[{"index":0,"codec_type":"video","codec_name":"hevc"},{"index":1,"codec_type":"audio","codec_name":"aac"}]}"#;

    struct StaticStdout(&'static str);

    impl FfprobeRunner for StaticStdout {
        fn stdout(&self, _path: &Path) -> Result<String, media_core::ProbeError> {
            Ok(self.0.to_string())
        }
    }

    struct FailingRunner;

    impl FfprobeRunner for FailingRunner {
        fn stdout(&self, _path: &Path) -> Result<String, media_core::ProbeError> {
            Err(media_core::ProbeError::Ffprobe("ffprobe failed".to_string()))
        }
    }

    #[test]
    fn default_probe_reads_hevc_from_runner_stdout() {
        let probe = DefaultFileProbe::new(StaticStdout(HEVC_STDOUT));
        let result = probe.probe(Path::new("movie.mkv")).expect("probe");
        assert_eq!(result.video[0].codec, "hevc");
        assert_eq!(result.audio[0].codec, "aac");
    }

    #[test]
    fn default_probe_returns_probe_error_when_runner_fails() {
        let probe = DefaultFileProbe::new(FailingRunner);
        let err = probe.probe(Path::new("movie.mkv")).expect_err("runner failure");
        assert!(matches!(err, media_core::ProbeError::Ffprobe(_)));
    }
}
