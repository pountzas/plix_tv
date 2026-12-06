use std::io::{Read, Write};
use std::net::{Ipv4Addr, Shutdown, SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde::Deserialize;
use tauri::AppHandle;
use tauri::Emitter;
use tauri_plugin_shell::process::CommandChild;
use tauri_plugin_shell::ShellExt;
use thiserror::Error;

pub const SIDECAR_NAME: &str = "media-server";
pub const HEALTH_HOST: &str = "127.0.0.1";
pub const HEALTH_PORT: u16 = 32400;
pub const HEALTH_PATH: &str = "/health";
const PLIX_HEALTH_BODY: &str = r#""status":"ok""#;

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct PlixHealthInfo {
    pub status: String,
    pub version: String,
    pub lan: bool,
}

pub fn bundled_media_server_version() -> &'static str {
    env!("PLIX_MEDIA_SERVER_VERSION")
}

pub fn health_socket_addr() -> SocketAddr {
    SocketAddr::from((Ipv4Addr::LOCALHOST, HEALTH_PORT))
}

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

    #[cfg(test)]
    pub fn fake_for_test() -> Self {
        Self { inner: None }
    }
}

/// Failed LAN restart after kill; may include a rolled-back managed child.
pub struct ManagedLanRestartError {
    pub error: SidecarError,
    pub restored_child: Option<SidecarChild>,
}

impl std::fmt::Display for ManagedLanRestartError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        std::fmt::Display::fmt(&self.error, f)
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
    plix_health_response_once_at(health_socket_addr())
}

pub fn plix_health_response_once_at(addr: SocketAddr) -> Result<String, SidecarError> {
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(2))
        .map_err(|err| SidecarError::NotReady(format!("connect {addr}: {err}")))?;
    stream
        .set_read_timeout(Some(Duration::from_secs(2)))
        .map_err(|err| SidecarError::NotReady(err.to_string()))?;
    let host = addr.ip().to_string();
    let port = addr.port();
    let request =
        format!("GET {HEALTH_PATH} HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n\r\n");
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

pub fn parse_plix_health_info(response: &str) -> Result<PlixHealthInfo, SidecarError> {
    let (_status_line, _headers, body) = split_http_response(response);
    serde_json::from_str(body.trim())
        .map_err(|err| SidecarError::NotReady(format!("GET /health JSON parse failed: {err}")))
}

pub fn plix_health_matches_desired(
    info: &PlixHealthInfo,
    lan_enabled: bool,
) -> Result<(), SidecarError> {
    if info.status != "ok" {
        return Err(SidecarError::NotReady(
            "GET /health status was not ok".into(),
        ));
    }
    let expected_version = bundled_media_server_version();
    if info.version != expected_version || info.lan != lan_enabled {
        return Err(SidecarError::NotReady(format!(
            "existing media-server version {} (lan={}) does not match bundled {expected_version} (lan={lan_enabled})",
            info.version, info.lan
        )));
    }
    Ok(())
}

pub fn plix_health_ok_once() -> Result<(), SidecarError> {
    plix_health_ok_once_at(health_socket_addr())
}

pub fn plix_health_ok_once_at(addr: SocketAddr) -> Result<(), SidecarError> {
    let response = plix_health_response_once_at(addr)?;
    if plix_health_response_is_ok(&response) {
        Ok(())
    } else {
        Err(SidecarError::NotReady(
            "GET /health did not return Plix JSON".into(),
        ))
    }
}

pub fn wait_for_plix_health(timeout: Duration) -> Result<(), SidecarError> {
    wait_for_plix_health_at(health_socket_addr(), timeout)
}

pub fn wait_for_plix_health_at(addr: SocketAddr, timeout: Duration) -> Result<(), SidecarError> {
    wait_for_plix_health_at_with(addr, timeout, plix_health_ok_once_at)
}

pub fn wait_for_plix_health_at_with(
    addr: SocketAddr,
    timeout: Duration,
    mut probe: impl FnMut(SocketAddr) -> Result<(), SidecarError>,
) -> Result<(), SidecarError> {
    let deadline = Instant::now() + timeout;
    let mut last_err = SidecarError::NotReady(format!("no Plix health response on {addr}"));
    while Instant::now() < deadline {
        match probe(addr) {
            Ok(()) => return Ok(()),
            Err(err) => {
                last_err = err;
                std::thread::sleep(Duration::from_millis(100));
            }
        }
    }
    Err(last_err)
}

pub fn wait_for_plix_health_down(timeout: Duration) -> Result<(), SidecarError> {
    wait_for_plix_health_down_at(health_socket_addr(), timeout)
}

pub fn wait_for_plix_health_down_at(
    addr: SocketAddr,
    timeout: Duration,
) -> Result<(), SidecarError> {
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if plix_health_ok_once_at(addr).is_err() {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Err(SidecarError::NotReady(format!(
        "127.0.0.1 health on {addr} still responds after stop"
    )))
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
    let addr = health_socket_addr();
    match plix_health_response_once() {
        Err(_) => {}
        Ok(response) if plix_health_response_is_ok(&response) => {
            let info = parse_plix_health_info(&response)?;
            plix_health_matches_desired(&info, lan_enabled)?;
            return Ok(SidecarAttach::External);
        }
        Ok(_) => {
            return Err(SidecarError::NotReady(format!(
                "{addr} is in use but did not return Plix /health"
            )));
        }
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

pub fn restart_managed_media_server_for_lan(
    external_server: bool,
    previous_lan: bool,
    desired_lan: bool,
    kill_managed_child: impl FnOnce(),
    respawn_with_lan: impl Fn(bool) -> Result<SidecarChild, SidecarError>,
) -> Result<SidecarChild, ManagedLanRestartError> {
    restart_managed_media_server_for_lan_with(
        external_server,
        previous_lan,
        desired_lan,
        kill_managed_child,
        || wait_for_plix_health_down(Duration::from_secs(3)),
        respawn_with_lan,
    )
}

pub fn restart_managed_media_server_for_lan_with(
    external_server: bool,
    previous_lan: bool,
    desired_lan: bool,
    kill_managed_child: impl FnOnce(),
    wait_health_down: impl FnOnce() -> Result<(), SidecarError>,
    respawn_with_lan: impl Fn(bool) -> Result<SidecarChild, SidecarError>,
) -> Result<SidecarChild, ManagedLanRestartError> {
    if external_server {
        return Err(ManagedLanRestartError {
            error: SidecarError::Spawn(
                "cannot change LAN mode while reusing an external media-server on the health port"
                    .into(),
            ),
            restored_child: None,
        });
    }
    kill_managed_child();
    if let Err(error) = wait_health_down() {
        return Err(ManagedLanRestartError {
            error,
            restored_child: None,
        });
    }
    match respawn_with_lan(desired_lan) {
        Ok(child) => Ok(child),
        Err(error) => {
            let restored_child = respawn_with_lan(previous_lan).ok();
            Err(ManagedLanRestartError {
                error,
                restored_child,
            })
        }
    }
}

pub fn emit_sidecar_startup(app: &AppHandle, status: &SidecarStartupStatus) {
    let _ = app.emit("sidecar-startup", status);
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EffectiveLanSnapshot {
    pub pref: bool,
    pub external_server: bool,
    pub phase: SidecarStartupPhase,
}

pub fn snapshot_effective_lan<C: Killable>(
    app_data_dir: &Path,
    manager: &SidecarManager<C>,
) -> EffectiveLanSnapshot {
    EffectiveLanSnapshot {
        pref: read_lan_enabled(app_data_dir),
        external_server: manager.external_server,
        phase: manager.startup.phase,
    }
}

pub fn effective_lan_enabled_from_snapshot(
    snapshot: &EffectiveLanSnapshot,
    mut probe_lan: impl FnMut() -> Option<bool>,
) -> bool {
    if snapshot.external_server {
        return snapshot.pref;
    }
    if !matches!(
        snapshot.phase,
        SidecarStartupPhase::ReadyManaged | SidecarStartupPhase::ReadyExternal
    ) {
        return snapshot.pref;
    }
    probe_lan().unwrap_or(snapshot.pref)
}

/// Managed-server LAN mode to restore when a toggle restart fails (`previous_lan` for respawn).
pub fn managed_lan_rollback_mode(
    snapshot: &EffectiveLanSnapshot,
    probe_lan: Option<bool>,
) -> bool {
    snapshot.pref
}

pub fn probe_managed_lan_from_health() -> Option<bool> {
    let response = plix_health_response_once().ok()?;
    if !plix_health_response_is_ok(&response) {
        return None;
    }
    parse_plix_health_info(&response).ok().map(|info| info.lan)
}

pub fn effective_lan_enabled_with_probe<C: Killable>(
    app_data_dir: &Path,
    manager: &SidecarManager<C>,
    probe_lan: impl FnMut() -> Option<bool>,
) -> bool {
    let snapshot = snapshot_effective_lan(app_data_dir, manager);
    effective_lan_enabled_from_snapshot(&snapshot, probe_lan)
}

#[allow(dead_code)]
pub fn effective_lan_enabled<C: Killable>(
    app_data_dir: &Path,
    manager: &SidecarManager<C>,
) -> bool {
    effective_lan_enabled_with_probe(app_data_dir, manager, probe_managed_lan_from_health)
}

pub fn set_lan_enabled_precheck(
    phase: SidecarStartupPhase,
    external_server: bool,
) -> Result<(), &'static str> {
    if external_server {
        return Err(
            "cannot change LAN mode while reusing an external media-server on the health port",
        );
    }
    if phase == SidecarStartupPhase::Starting {
        return Err("cannot change LAN mode while the media-server is still starting");
    }
    Ok(())
}

pub fn retry_sidecar_startup_precheck(phase: SidecarStartupPhase) -> Result<(), &'static str> {
    if phase != SidecarStartupPhase::Failed {
        return Err("media-server startup can only be retried after a failure");
    }
    Ok(())
}

pub fn track_managed_child_after_lan_restart<C: Killable>(
    manager: &mut SidecarManager<C>,
    child: C,
) {
    manager.set_child(child);
    manager.external_server = false;
    manager.startup = SidecarStartupStatus::ready_managed();
    manager.keep_alive = true;
}

pub fn track_managed_child_then_persist_lan_pref<C: Killable>(
    manager: &mut SidecarManager<C>,
    child: C,
    write_pref: impl FnOnce() -> Result<(), SidecarError>,
) -> Result<(), SidecarError> {
    track_managed_child_after_lan_restart(manager, child);
    write_pref()
}

pub fn lan_pref_persist_user_error(enabled: bool, error: &SidecarError) -> String {
    let mode = if enabled { "enabled" } else { "disabled" };
    format!(
        "LAN mode is {mode} on the media-server but the on-disk preference could not be saved: {error}"
    )
}

pub fn track_managed_child_persist_lan_pref_then_emit<C: Killable>(
    manager: &mut SidecarManager<C>,
    child: C,
    write_pref: impl FnOnce() -> Result<(), SidecarError>,
    emit: impl FnOnce(&SidecarStartupStatus),
) -> Result<(), SidecarError> {
    let persisted = track_managed_child_then_persist_lan_pref(manager, child, write_pref);
    emit(&manager.startup);
    persisted
}

pub fn attach_media_server_in_background<F>(
    app: AppHandle,
    db_path: PathBuf,
    lan_enabled: bool,
    on_complete: F,
) where
    F: FnOnce(&AppHandle, Result<SidecarAttach, SidecarError>) + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(move || {
        let result = ensure_media_server(&app, &db_path, lan_enabled);
        on_complete(&app, result);
    });
}

#[cfg(test)]
mod tests {
    use std::net::TcpListener;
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
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind ephemeral port");
        let addr = listener.local_addr().expect("local addr");
        drop(listener);
        let err = wait_for_plix_health_at(addr, Duration::from_millis(250)).unwrap_err();
        assert!(matches!(err, SidecarError::NotReady(_)));
    }

    #[test]
    fn wait_for_plix_health_at_retries_until_probe_succeeds() {
        use std::sync::atomic::{AtomicU32, Ordering};

        let attempts = AtomicU32::new(0);
        let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, 9));
        wait_for_plix_health_at_with(addr, Duration::from_secs(1), |_| {
            let count = attempts.fetch_add(1, Ordering::SeqCst);
            if count < 2 {
                Err(SidecarError::NotReady("not yet".into()))
            } else {
                Ok(())
            }
        })
        .expect("retries");
        assert!(attempts.load(Ordering::SeqCst) >= 3);
    }

    #[test]
    fn plix_health_matches_desired_rejects_version_or_lan_mismatch() {
        let version = bundled_media_server_version().to_string();
        let ok = PlixHealthInfo {
            status: "ok".into(),
            version: version.clone(),
            lan: true,
        };
        plix_health_matches_desired(&ok, true).expect("matching health");
        let wrong_lan = PlixHealthInfo {
            lan: false,
            ..ok.clone()
        };
        assert!(plix_health_matches_desired(&wrong_lan, true).is_err());
        let wrong_version = PlixHealthInfo {
            version: "9.9.9".into(),
            ..ok
        };
        assert!(plix_health_matches_desired(&wrong_version, true).is_err());
    }

    #[derive(Debug, Default)]
    struct CountingFakeChild {
        kills: u32,
    }

    impl Killable for CountingFakeChild {
        fn kill(&mut self) {
            self.kills += 1;
        }
    }

    #[test]
    fn restart_managed_lan_rejects_external_server() {
        let mut child = CountingFakeChild::default();
        let result = restart_managed_media_server_for_lan_with(
            true,
            false,
            true,
            || child.kill(),
            || Ok(()),
            |_| Err(SidecarError::Spawn("should not respawn".into())),
        );
        let Err(failure) = result else {
            panic!("expected external-server rejection");
        };
        assert!(matches!(failure.error, SidecarError::Spawn(_)));
        assert!(failure.restored_child.is_none());
        assert_eq!(child.kills, 0);
    }

    #[test]
    fn restart_managed_lan_fails_when_health_stays_up_after_kill() {
        let mut child = CountingFakeChild::default();
        let result = restart_managed_media_server_for_lan_with(
            false,
            false,
            true,
            || child.kill(),
            || {
                Err(SidecarError::NotReady(
                    "127.0.0.1 health still responds after stop".into(),
                ))
            },
            |_| Err(SidecarError::Spawn("should not respawn".into())),
        );
        let Err(failure) = result else {
            panic!("expected health-stays-up failure");
        };
        assert!(matches!(failure.error, SidecarError::NotReady(_)));
        assert!(failure.restored_child.is_none());
        assert_eq!(child.kills, 1);
    }

    #[test]
    fn restart_managed_lan_restores_effective_lan_when_pref_is_stale_and_respawn_fails() {
        let mut child = CountingFakeChild::default();
        let attempts = std::sync::Mutex::new(Vec::<bool>::new());
        let result = restart_managed_media_server_for_lan_with(
            false,
            true,
            false,
            || child.kill(),
            || Ok(()),
            |lan| {
                attempts.lock().expect("lock").push(lan);
                if !lan {
                    Err(SidecarError::Spawn("spawn failed".into()))
                } else {
                    Ok(SidecarChild::fake_for_test())
                }
            },
        );
        let Err(failure) = result else {
            panic!("expected managed LAN restart failure");
        };
        assert!(matches!(failure.error, SidecarError::Spawn(_)));
        assert!(
            failure.restored_child.is_some(),
            "rollback child must be returned to the caller"
        );
        assert_eq!(*attempts.lock().expect("lock"), vec![false, true]);
        assert_eq!(child.kills, 1);
    }

    #[test]
    fn restart_managed_lan_restores_previous_lan_when_respawn_fails() {
        let mut child = CountingFakeChild::default();
        let attempts = std::sync::Mutex::new(Vec::<bool>::new());
        let result = restart_managed_media_server_for_lan_with(
            false,
            false,
            true,
            || child.kill(),
            || Ok(()),
            |lan| {
                attempts.lock().expect("lock").push(lan);
                if lan {
                    Err(SidecarError::Spawn("spawn failed".into()))
                } else {
                    Ok(SidecarChild::fake_for_test())
                }
            },
        );
        let Err(failure) = result else {
            panic!("expected managed LAN restart failure");
        };
        assert!(matches!(failure.error, SidecarError::Spawn(_)));
        assert!(
            failure.restored_child.is_some(),
            "rollback child must be returned to the caller"
        );
        assert_eq!(*attempts.lock().expect("lock"), vec![true, false]);
        assert_eq!(child.kills, 1);
    }

    #[test]
    fn effective_lan_enabled_uses_health_when_pref_is_stale() {
        let dir = tempfile::tempdir().expect("tempdir");
        let mut manager = SidecarManager::new(FakeChild::default(), true);
        manager.startup = SidecarStartupStatus::ready_managed();
        let effective = effective_lan_enabled_with_probe(dir.path(), &manager, || Some(true));
        assert!(effective);
    }

    #[test]
    fn effective_lan_enabled_falls_back_to_pref_when_health_is_unavailable() {
        let dir = tempfile::tempdir().expect("tempdir");
        write_lan_enabled(dir.path(), true).expect("write pref");
        let mut manager = SidecarManager::new(FakeChild::default(), true);
        manager.startup = SidecarStartupStatus::ready_managed();
        let effective = effective_lan_enabled_with_probe(dir.path(), &manager, || None);
        assert!(effective);
    }

    #[test]
    fn set_lan_enabled_precheck_rejects_while_startup_is_starting() {
        assert!(set_lan_enabled_precheck(SidecarStartupPhase::Starting, false).is_err());
    }

    #[test]
    fn set_lan_enabled_precheck_allows_ready_managed() {
        set_lan_enabled_precheck(SidecarStartupPhase::ReadyManaged, false).expect("allowed");
    }

    #[test]
    fn set_lan_enabled_precheck_rejects_external_server() {
        assert!(set_lan_enabled_precheck(SidecarStartupPhase::ReadyManaged, true).is_err());
    }

    #[test]
    fn retry_sidecar_startup_precheck_allows_only_failed() {
        retry_sidecar_startup_precheck(SidecarStartupPhase::Failed).expect("failed");
        assert!(retry_sidecar_startup_precheck(SidecarStartupPhase::Starting).is_err());
        assert!(retry_sidecar_startup_precheck(SidecarStartupPhase::ReadyManaged).is_err());
        assert!(retry_sidecar_startup_precheck(SidecarStartupPhase::ReadyExternal).is_err());
    }

    #[test]
    fn track_managed_child_then_persist_lan_pref_keeps_child_when_write_fails() {
        let mut manager = SidecarManager::<FakeChild>::empty(true);
        assert!(manager.child.is_none());
        let result =
            track_managed_child_then_persist_lan_pref(&mut manager, FakeChild::default(), || {
                Err(SidecarError::Spawn("disk full".into()))
            });
        assert!(result.is_err());
        assert!(manager.child.is_some());
        assert_eq!(manager.startup.phase, SidecarStartupPhase::ReadyManaged);
    }

    #[test]
    fn lan_pref_persist_user_error_uses_disabled_mode() {
        let err = SidecarError::Spawn("disk full".into());
        let message = lan_pref_persist_user_error(false, &err);
        assert!(message.contains("LAN mode is disabled"));
        assert!(!message.contains("active"));
    }

    #[test]
    fn lan_pref_persist_user_error_uses_enabled_mode() {
        let err = SidecarError::Spawn("disk full".into());
        let message = lan_pref_persist_user_error(true, &err);
        assert!(message.contains("LAN mode is enabled"));
    }

    #[test]
    fn track_managed_child_persist_lan_pref_then_emit_emits_after_failed_write() {
        use std::sync::atomic::{AtomicU32, Ordering};

        let mut manager = SidecarManager::<FakeChild>::empty(true);
        let emit_count = AtomicU32::new(0);
        let result = track_managed_child_persist_lan_pref_then_emit(
            &mut manager,
            FakeChild::default(),
            || Err(SidecarError::Spawn("disk full".into())),
            |status| {
                emit_count.fetch_add(1, Ordering::SeqCst);
                assert_eq!(status.phase, SidecarStartupPhase::ReadyManaged);
            },
        );
        assert!(result.is_err());
        assert_eq!(emit_count.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn wait_for_plix_health_down_at_succeeds_when_listener_stops() {
        let (addr_tx, addr_rx) = std::sync::mpsc::channel();
        let version = bundled_media_server_version();
        std::thread::spawn(move || {
            let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
            addr_tx
                .send(listener.local_addr().expect("addr"))
                .expect("addr");
            if let Ok((mut stream, _)) = listener.accept() {
                let body = format!(r#"{{"status":"ok","version":"{version}","lan":false}}"#);
                let response = format!(
                    "HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{body}",
                    body.len()
                );
                let _ = stream.write_all(response.as_bytes());
                let _ = stream.shutdown(Shutdown::Write);
            }
            drop(listener);
        });
        let addr = addr_rx.recv().expect("server addr");
        let deadline = Instant::now() + Duration::from_secs(1);
        while Instant::now() < deadline {
            if plix_health_ok_once_at(addr).is_ok() {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        wait_for_plix_health_down_at(addr, Duration::from_secs(1)).expect("health down");
    }
}
