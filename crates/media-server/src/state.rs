use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use media_core::{probe_result_from_ffprobe_json, HwAccel, PairingPin, Probe, ProbeError};
use sqlx::SqlitePool;

use crate::artwork::ArtworkSource;
use crate::greek_free_tv::default_greek_free_tv_provider;
use crate::hub::DeviceHub;
use crate::media_ticket::MediaTicketStore;
use crate::pairing_guard::{new_shared_pairing_guard, SharedPairingGuard};
use crate::poster_cache::PosterCache;
use crate::scan_registry::LibraryScanRegistry;
use crate::thumbnail_cache::ThumbnailCache;
use crate::tmdb::TmdbClient;
use crate::transcode::{CommandFfmpeg, Ffmpeg, FfmpegSession};
use crate::watch_providers::DEFAULT_WATCH_PROVIDER_CACHE_TTL;
use crate::ServerConfig;

type GreekFreeTvProviderHandle =
    std::sync::Arc<dyn crate::greek_free_tv::GreekFreeTvProvider + Send + Sync>;

/// How long a playback session and its HLS job may sit with no playback
/// command and no playlist or segment read before they are stopped and removed.
pub const SESSION_IDLE_TIMEOUT: Duration = Duration::from_mins(30);

#[derive(Clone)]
pub struct PlaybackSession {
    /// `None` for a local session, which has no TV to command.
    pub target_device_id: Option<String>,
    pub last_activity: Instant,
}

pub type SessionTargets = Arc<Mutex<HashMap<String, PlaybackSession>>>;

/// Live playback position reported by the device that owns the session.
pub type SessionPositions = Arc<Mutex<HashMap<String, u64>>>;

pub struct HlsJob {
    pub out_dir: PathBuf,
    pub ffmpeg_session: FfmpegSession,
    pub media_id: String,
    pub last_activity: Instant,
}

pub type HlsJobs = Arc<Mutex<HashMap<String, HlsJob>>>;

#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    pub lan_enabled: bool,
    /// SHA-256 (hex) of the LAN TLS certificate, returned once at pairing.
    pub lan_cert_sha256: Option<Arc<str>>,
    pub pairing_pin: Arc<Mutex<Option<PairingPin>>>,
    pub pairing_guard: SharedPairingGuard,
    pub hub: DeviceHub,
    pub media_tickets: MediaTicketStore,
    /// Upper bound on long-poll wait for `GET .../events/poll`.
    pub event_poll_wait_max: Duration,
    pub sessions: SessionTargets,
    pub session_positions: SessionPositions,
    pub probe: Arc<dyn Probe + Send + Sync>,
    pub ffmpeg: Arc<dyn Ffmpeg>,
    pub hls_jobs: HlsJobs,
    pub posters: PosterCache,
    pub thumbnails: ThumbnailCache,
    /// Test hook: force a specific ffmpeg binary for memory video thumbnails.
    pub thumbnail_ffmpeg_bin: Option<PathBuf>,
    pub artwork: Arc<dyn ArtworkSource>,
    pub tmdb: Arc<TmdbClient>,
    pub hw_accel: HwAccel,
    /// Idle time before a session and its HLS job are stopped and removed.
    pub session_idle_timeout: Duration,
    /// Root directory for OTA artifacts (`android-tv/`, `mobile/`, …).
    pub updates_dir: PathBuf,
    /// Last successful `last_seen_at` DB write per device, for throttling bearer traffic.
    pub device_last_seen_throttle: Arc<Mutex<HashMap<String, u64>>>,
    pub library_scans: LibraryScanRegistry,
    pub watch_provider_cache_ttl: Duration,
    pub greek_free_tv_provider: GreekFreeTvProviderHandle,
}

impl AppState {
    #[must_use]
    pub fn new(pool: SqlitePool) -> Self {
        let tmdb = Arc::new(TmdbClient::from_key(None));
        Self {
            pool,
            lan_enabled: false,
            lan_cert_sha256: None,
            pairing_pin: Arc::new(Mutex::new(None)),
            pairing_guard: new_shared_pairing_guard(),
            hub: DeviceHub::new(),
            media_tickets: MediaTicketStore::new(),
            event_poll_wait_max: Duration::from_secs(3),
            sessions: Arc::new(Mutex::new(HashMap::new())),
            session_positions: Arc::new(Mutex::new(HashMap::new())),
            probe: Arc::new(DefaultFileProbe::production()),
            ffmpeg: Arc::new(CommandFfmpeg::new()),
            hls_jobs: Arc::new(Mutex::new(HashMap::new())),
            posters: PosterCache::new(),
            thumbnails: ThumbnailCache::new(),
            thumbnail_ffmpeg_bin: None,
            artwork: tmdb.clone(),
            tmdb,
            hw_accel: HwAccel::None,
            session_idle_timeout: SESSION_IDLE_TIMEOUT,
            updates_dir: PathBuf::from("updates"),
            device_last_seen_throttle: Arc::new(Mutex::new(HashMap::new())),
            library_scans: LibraryScanRegistry::default(),
            watch_provider_cache_ttl: DEFAULT_WATCH_PROVIDER_CACHE_TTL,
            greek_free_tv_provider: default_greek_free_tv_provider(),
        }
    }

    #[must_use]
    pub fn from_config(pool: SqlitePool, cfg: &ServerConfig) -> Self {
        Self::from_config_with_tls(pool, cfg, None)
    }

    pub fn from_config_with_tls(
        pool: SqlitePool,
        cfg: &ServerConfig,
        lan_cert_sha256: Option<String>,
    ) -> Self {
        let tmdb = Arc::new(TmdbClient::from_key(cfg.tmdb_api_key.clone()));
        Self {
            pool,
            lan_enabled: cfg.lan_enabled,
            lan_cert_sha256: lan_cert_sha256.map(Arc::<str>::from),
            pairing_pin: Arc::new(Mutex::new(None)),
            pairing_guard: new_shared_pairing_guard(),
            hub: DeviceHub::new(),
            media_tickets: MediaTicketStore::new(),
            event_poll_wait_max: Duration::from_secs(3),
            sessions: Arc::new(Mutex::new(HashMap::new())),
            session_positions: Arc::new(Mutex::new(HashMap::new())),
            probe: Arc::new(DefaultFileProbe::production()),
            ffmpeg: Arc::new(CommandFfmpeg::new()),
            hls_jobs: Arc::new(Mutex::new(HashMap::new())),
            posters: match &cfg.poster_dir {
                Some(dir) => PosterCache::open(dir),
                None => PosterCache::new(),
            },
            thumbnails: match &cfg.thumbnails_dir {
                Some(dir) => ThumbnailCache::open(dir),
                None => ThumbnailCache::new(),
            },
            thumbnail_ffmpeg_bin: None,
            artwork: tmdb.clone(),
            tmdb,
            hw_accel: crate::tools::server_hw_accel(),
            session_idle_timeout: SESSION_IDLE_TIMEOUT,
            updates_dir: cfg.updates_dir.clone().unwrap_or_else(|| {
                cfg.db_path
                    .as_deref()
                    .map_or_else(|| PathBuf::from("updates"), crate::config::updates_dir_for)
            }),
            device_last_seen_throttle: Arc::new(Mutex::new(HashMap::new())),
            library_scans: LibraryScanRegistry::default(),
            watch_provider_cache_ttl: DEFAULT_WATCH_PROVIDER_CACHE_TTL,
            greek_free_tv_provider: default_greek_free_tv_provider(),
        }
    }

    /// Playback commands and HLS playlist or segment reads count as activity.
    pub fn note_playback_activity(&self, session_id: &str) {
        let now = Instant::now();
        if let Ok(mut sessions) = self.sessions.lock() {
            if let Some(session) = sessions.get_mut(session_id) {
                session.last_activity = now;
            }
        }
        if let Ok(mut jobs) = self.hls_jobs.lock() {
            if let Some(job) = jobs.get_mut(session_id) {
                job.last_activity = now;
            }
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
            Err(media_core::ProbeError::Ffprobe(
                "ffprobe failed".to_string(),
            ))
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
        let err = probe
            .probe(Path::new("movie.mkv"))
            .expect_err("runner failure");
        assert!(matches!(err, media_core::ProbeError::Ffprobe(_)));
    }
}
