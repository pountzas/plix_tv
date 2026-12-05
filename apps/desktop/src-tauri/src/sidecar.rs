use std::io::{Read, Write};
use std::net::{Ipv4Addr, Shutdown, SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use tauri::AppHandle;
use tauri_plugin_shell::process::CommandChild;
use tauri_plugin_shell::ShellExt;
use thiserror::Error;

pub const SIDECAR_NAME: &str = "media-server";
pub const HEALTH_HOST: &str = "127.0.0.1";
pub const HEALTH_PORT: u16 = 32400;
pub const HEALTH_PATH: &str = "/health";
const PLIX_HEALTH_BODY: &str = r#""status":"ok""#;

#[derive(Debug, Error)]
pub enum SidecarError {
    #[error("sidecar spawn failed: {0}")]
    Spawn(String),
    #[error("sidecar did not become ready: {0}")]
    NotReady(String),
}

/// Action taken when the main window close is requested.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CloseAction {
    /// Hide the window; leave the sidecar running.
    Hide,
    /// Allow the window to close; kill the sidecar if present.
    Exit,
}

/// Killable process handle (real sidecar child or test double).
pub trait Killable {
    fn kill(&mut self);
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SidecarStartupPhase {
    Starting,
    ReadyManaged,
    ReadyExternal,
    Failed,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct SidecarStartupStatus {
    pub phase: SidecarStartupPhase,
    pub detail: Option<String>,
}

impl SidecarStartupStatus {
    pub fn starting() -> Self {
        Self {
            phase: SidecarStartupPhase::Starting,
            detail: None,
        }
    }

    pub fn ready_managed() -> Self {
        Self {
            phase: SidecarStartupPhase::ReadyManaged,
            detail: None,
        }
    }

    pub fn ready_external() -> Self {
        Self {
            phase: SidecarStartupPhase::ReadyExternal,
            detail: None,
        }
    }

    pub fn failed(message: impl Into<String>) -> Self {
        Self {
            phase: SidecarStartupPhase::Failed,
            detail: Some(message.into()),
        }
    }
}

pub enum SidecarAttach {
    Managed(SidecarChild),
    External,
}

/// Tracks the media-server sidecar and whether tray keep-alive is active.
pub struct SidecarManager<C: Killable> {
    pub child: Option<C>,
    pub keep_alive: bool,
    pub external_server: bool,
    pub startup: SidecarStartupStatus,
}

impl<C: Killable> SidecarManager<C> {
    #[allow(dead_code)] // used by unit tests; production uses empty()+set_child
    pub fn new(child: C, keep_alive: bool) -> Self {
        Self {
            child: Some(child),
            keep_alive,
            external_server: false,
            startup: SidecarStartupStatus::ready_managed(),
        }
    }

    pub fn empty(keep_alive: bool) -> Self {
        Self {
            child: None,
            keep_alive,
            external_server: false,
            startup: SidecarStartupStatus::starting(),
        }
    }

    pub fn set_child(&mut self, child: C) {
        self.child = Some(child);
    }

    /// When `keep_alive` is true, hide instead of killing the child.
    pub fn handle_close_requested(&mut self) -> CloseAction {
        if self.keep_alive {
            CloseAction::Hide
        } else {
            if let Some(mut child) = self.child.take() {
                child.kill();
            }
            CloseAction::Exit
        }
    }
}

/// Owned shell sidecar process.
pub struct SidecarChild {
    inner: Option<CommandChild>,
}

impl SidecarChild {
    pub fn from_command_child(child: CommandChild) -> Self {
        Self { inner: Some(child) }
    }
}

impl Killable for SidecarChild {
    fn kill(&mut self) {
        if let Some(child) = self.inner.take() {
            let _ = child.kill();
        }
    }
}

pub fn plix_health_response_once() -> Result<String, SidecarError> {
    let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, HEALTH_PORT));
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(2))
        .map_err(|err| SidecarError::NotReady(format!("connect {addr}: {err}")))?;
    stream
        .set_read_timeout(Some(Duration::from_secs(2)))
        .map_err(|err| SidecarError::NotReady(err.to_string()))?;
    let request = format!(
        "GET {HEALTH_PATH} HTTP/1.1\r\nHost: {HEALTH_HOST}:{HEALTH_PORT}\r\nConnection: close\r\n\r\n"
    );
    stream
        .write_all(request.as_bytes())
        .map_err(|err| SidecarError::NotReady(err.to_string()))?;
    let _ = stream.shutdown(Shutdown::Write);
    let mut buf = Vec::with_capacity(1024);
    stream
        .read_to_end(&mut buf)
        .map_err(|err| SidecarError::NotReady(err.to_string()))?;
    String::from_utf8(buf).map_err(|err| SidecarError::NotReady(err.to_string()))
}

pub fn plix_health_response_is_ok(response: &str) -> bool {
    let (status_line, _headers, body) = split_http_response(response);
    let Some(status_line) = status_line else {
        return false;
    };
    if !status_line.starts_with("HTTP/1.1 200") && !status_line.starts_with("HTTP/1.0 200") {
        return false;
    }
    body.contains(PLIX_HEALTH_BODY)
}

fn split_http_response(response: &str) -> (Option<&str>, &str, &str) {
    let mut sections = response.splitn(2, "\r\n\r\n");
    let head = sections.next().unwrap_or("");
    let body = sections.next().unwrap_or("");
    let mut lines = head.lines();
    let status_line = lines.next();
    (status_line, head, body)
}

pub fn plix_health_ok_once() -> Result<(), SidecarError> {
    let response = plix_health_response_once()?;
    if plix_health_response_is_ok(&response) {
        Ok(())
    } else {
        Err(SidecarError::NotReady(
            "GET /health did not return Plix JSON".into(),
        ))
    }
}

pub fn wait_for_plix_health(timeout: Duration) -> Result<(), SidecarError> {
    let deadline = Instant::now() + timeout;
    let mut last_err = SidecarError::NotReady(format!(
        "no Plix health response on {HEALTH_HOST}:{HEALTH_PORT}"
    ));
    while Instant::now() < deadline {
        match plix_health_ok_once() {
            Ok(()) => return Ok(()),
            Err(err) => {
                last_err = err;
                std::thread::sleep(Duration::from_millis(100));
            }
        }
    }
    Err(last_err)
}

pub fn lan_pref_path(app_data_dir: &Path) -> std::path::PathBuf {
    app_data_dir.join("lan_enabled")
}

pub fn read_lan_enabled(app_data_dir: &Path) -> bool {
    let path = lan_pref_path(app_data_dir);
    let Ok(raw) = std::fs::read_to_string(path) else {
        return false;
    };
    matches!(raw.trim().to_ascii_lowercase().as_str(), "1" | "true")
}

pub fn write_lan_enabled(app_data_dir: &Path, enabled: bool) -> Result<(), SidecarError> {
    let path = lan_pref_path(app_data_dir);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| SidecarError::Spawn(e.to_string()))?;
    }
    let value = if enabled { "1" } else { "0" };
    std::fs::write(&path, value).map_err(|e| SidecarError::Spawn(e.to_string()))
}

/// Env vars passed to the media-server sidecar.
/// App update bundles live beside the sqlite file: `.../media.db` → `.../updates`.
pub fn updates_dir_for_db(db_path: &Path) -> PathBuf {
    match db_path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join("updates"),
        _ => PathBuf::from("updates"),
    }
}

pub fn media_server_env(
    db_path: &str,
    lan_enabled: bool,
    tmdb_api_key: Option<&str>,
    updates_dir: &str,
) -> Vec<(String, String)> {
    let mut env = vec![
        ("PLIX_DB_PATH".into(), db_path.to_string()),
        ("PLIX_UPDATES_DIR".into(), updates_dir.to_string()),
    ];
    if lan_enabled {
        env.push(("PLIX_LAN_ENABLED".into(), "1".into()));
    }
    if let Some(key) = tmdb_api_key.map(str::trim).filter(|key| !key.is_empty()) {
        env.push(("TMDB_API_KEY".into(), key.to_string()));
    }
    env
}

pub fn bundled_dir() -> Option<PathBuf> {
    std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(Path::to_path_buf))
}

/// Locate `mpv` the way the media server locates ffmpeg: beside the running
/// executable, then on `PATH`. Also accepts Tauri's pre-install triple suffix.
pub fn resolve_mpv_binary(dir: Option<&Path>) -> PathBuf {
    if let Some(dir) = dir {
        let with_exe = dir.join("mpv.exe");
        if with_exe.is_file() {
            return with_exe;
        }
        let plain = dir.join("mpv");
        if plain.is_file() {
            return plain;
        }
        let triple = dir.join(mpv_target_filename());
        if triple.is_file() {
            return triple;
        }
    }
    PathBuf::from("mpv")
}

fn mpv_target_filename() -> String {
    let triple = env!("PLIX_TARGET_TRIPLE");
    if cfg!(windows) {
        format!("mpv-{triple}.exe")
    } else {
        format!("mpv-{triple}")
    }
}

pub fn spawn_media_server_child(
    app: &AppHandle,
    db_path: &Path,
    lan_enabled: bool,
) -> Result<SidecarChild, SidecarError> {
    let updates_dir = updates_dir_for_db(db_path)
        .to_str()
        .ok_or_else(|| SidecarError::Spawn("updates dir is not UTF-8".into()))?
        .to_string();

    let db_path = db_path
        .to_str()
        .ok_or_else(|| SidecarError::Spawn("database path is not UTF-8".into()))?
        .to_string();

    let mut command = app
        .shell()
        .sidecar(SIDECAR_NAME)
        .map_err(|e| SidecarError::Spawn(e.to_string()))?;

    let tmdb_api_key = std::env::var("TMDB_API_KEY").ok();
    for (key, value) in
        media_server_env(&db_path, lan_enabled, tmdb_api_key.as_deref(), &updates_dir)
    {
        command = command.env(key, value);
    }

    let (_rx, child) = command
        .spawn()
        .map_err(|e| SidecarError::Spawn(e.to_string()))?;

    wait_for_plix_health(Duration::from_secs(15))?;
    if plix_health_ok_once().is_err() {
        let _ = child.kill();
        return Err(SidecarError::Spawn(
            "media-server exited before health checks passed".into(),
        ));
    }
    Ok(SidecarChild::from_command_child(child))
}

pub fn ensure_media_server(
    app: &AppHandle,
    db_path: &Path,
    lan_enabled: bool,
) -> Result<SidecarAttach, SidecarError> {
    if plix_health_ok_once().is_ok() {
        return Ok(SidecarAttach::External);
    }

    Ok(SidecarAttach::Managed(spawn_media_server_child(
        app,
        db_path,
        lan_enabled,
    )?))
}

pub fn respawn_media_server(
    app: &AppHandle,
    db_path: &Path,
    lan_enabled: bool,
) -> Result<SidecarChild, SidecarError> {
    if plix_health_ok_once().is_ok() {
        return Err(SidecarError::Spawn(format!(
            "{HEALTH_HOST}:{HEALTH_PORT} already serves Plix /health; stop the other media-server and retry"
        )));
    }
    spawn_media_server_child(app, db_path, lan_enabled)
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::*;

    #[derive(Debug, Default)]
    struct FakeChild {
        killed: bool,
    }

    impl Killable for FakeChild {
        fn kill(&mut self) {
            self.killed = true;
        }
    }

    #[test]
    fn health_host_is_loopback_only() {
        assert_eq!(HEALTH_HOST, "127.0.0.1");
    }

    #[test]
    fn media_server_env_omits_lan_when_disabled() {
        let env = media_server_env("data/media.db", false, None, "data/updates");
        assert_eq!(
            env,
            vec![
                ("PLIX_DB_PATH".into(), "data/media.db".into()),
                ("PLIX_UPDATES_DIR".into(), "data/updates".into()),
            ]
        );
    }

    #[test]
    fn media_server_env_sets_lan_when_enabled() {
        let env = media_server_env("data/media.db", true, None, "data/updates");
        assert!(env
            .iter()
            .any(|(k, v)| k == "PLIX_DB_PATH" && v == "data/media.db"));
        assert!(env.iter().any(|(k, v)| k == "PLIX_LAN_ENABLED" && v == "1"));
        assert!(!env.iter().any(|(k, _)| k == "TMDB_API_KEY"));
    }

    #[test]
    fn updates_dir_for_db_sits_beside_the_database() {
        assert_eq!(
            updates_dir_for_db(Path::new("C:/plix/media.db")),
            PathBuf::from("C:/plix/updates"),
        );
        assert_eq!(
            updates_dir_for_db(Path::new("media.db")),
            PathBuf::from("updates"),
        );
    }

    #[test]
    fn media_server_env_forwards_tmdb_key_when_present() {
        let env = media_server_env("data/media.db", false, Some("  test-key  "), "data/updates");
        assert!(env
            .iter()
            .any(|(k, v)| k == "TMDB_API_KEY" && v == "test-key"));
        let omitted = media_server_env("data/media.db", false, Some("   "), "data/updates");
        assert!(!omitted.iter().any(|(k, _)| k == "TMDB_API_KEY"));
    }

    #[test]
    fn lan_pref_round_trip() {
        let dir = std::env::temp_dir().join(format!("plix-lan-pref-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("temp dir");
        assert!(!read_lan_enabled(&dir));
        write_lan_enabled(&dir, true).expect("write true");
        assert!(read_lan_enabled(&dir));
        write_lan_enabled(&dir, false).expect("write false");
        assert!(!read_lan_enabled(&dir));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn close_requested_keep_alive_does_not_kill_child() {
        let mut manager = SidecarManager::new(FakeChild::default(), true);
        let action = manager.handle_close_requested();
        assert_eq!(action, CloseAction::Hide);
        assert_eq!(manager.child.as_ref().map(|c| c.killed), Some(false));
    }

    #[test]
    fn resolve_mpv_binary_prefers_mpv_exe_beside_the_directory() {
        let dir = temp_dir("mpv-exe");
        let exe = dir.join("mpv.exe");
        let plain = dir.join("mpv");
        std::fs::write(&exe, b"exe").expect("write mpv.exe");
        std::fs::write(&plain, b"plain").expect("write mpv");
        assert_eq!(resolve_mpv_binary(Some(&dir)), exe);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolve_mpv_binary_uses_plain_name_when_exe_is_absent() {
        let dir = temp_dir("mpv-plain");
        let plain = dir.join("mpv");
        std::fs::write(&plain, b"plain").expect("write mpv");
        assert_eq!(resolve_mpv_binary(Some(&dir)), plain);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolve_mpv_binary_uses_target_triple_name_before_path() {
        let dir = temp_dir("mpv-triple");
        let triple = dir.join(super::mpv_target_filename());
        std::fs::write(&triple, b"triple").expect("write triple mpv");
        assert_eq!(resolve_mpv_binary(Some(&dir)), triple);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolve_mpv_binary_falls_back_to_path_name() {
        let dir = temp_dir("mpv-missing");
        assert_eq!(resolve_mpv_binary(Some(&dir)), PathBuf::from("mpv"));
        assert_eq!(resolve_mpv_binary(None), PathBuf::from("mpv"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("plix-{label}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("temp dir");
        dir
    }

    #[test]
    fn close_requested_without_keep_alive_kills_child() {
        let mut manager = SidecarManager::new(FakeChild::default(), false);
        let action = manager.handle_close_requested();
        assert_eq!(action, CloseAction::Exit);
        assert!(manager.child.is_none());
    }

    #[test]
    fn plix_health_response_is_ok_accepts_json_body() {
        let response =
            "HTTP/1.1 200 OK\r\ncontent-type: application/json\r\n\r\n{\"status\":\"ok\"}";
        assert!(plix_health_response_is_ok(response));
    }

    #[test]
    fn plix_health_response_is_ok_rejects_wrong_status() {
        let response = "HTTP/1.1 503 Service Unavailable\r\n\r\n{\"status\":\"ok\"}";
        assert!(!plix_health_response_is_ok(response));
    }

    #[test]
    fn plix_health_response_is_ok_rejects_foreign_body() {
        let response = "HTTP/1.1 200 OK\r\n\r\nnot-plix";
        assert!(!plix_health_response_is_ok(response));
    }

    #[test]
    fn wait_for_plix_health_times_out_when_port_is_closed() {
        let err = wait_for_plix_health(Duration::from_millis(250)).unwrap_err();
        assert!(matches!(err, SidecarError::NotReady(_)));
    }
}
