mod player;
mod player_embed;
mod player_mpv;
mod player_mpv_ipc;
mod sidecar;
mod tv_update;

use std::net::Ipv4Addr;
use std::path::PathBuf;
use std::sync::Mutex;

use player::{MediaPlayer, PlayerError};
use player_embed::VideoEmbedSurface;
use player_mpv::{MpvLaunch, MpvPlayer};
use player_mpv_ipc::parse_mpv_ipc_event_line;
use sidecar::{CloseAction, Killable, SidecarChild, SidecarManager};
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::path::BaseDirectory;
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, WindowEvent};

struct AppPlayer(Mutex<MpvPlayer>);

struct AppVideoSurface(Mutex<Option<VideoEmbedSurface>>);

#[derive(Clone, Copy, serde::Deserialize)]
struct PlayerBounds {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

fn desktop_player(exe_dir: Option<&std::path::Path>) -> MpvPlayer {
    MpvPlayer::new(MpvLaunch::binary(sidecar::resolve_mpv_binary(exe_dir)))
}

struct AppSidecar(Mutex<SidecarManager<SidecarChild>>);

#[cfg(windows)]
fn main_window_hwnd(app: &tauri::AppHandle) -> Result<isize, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "main window is missing".to_string())?;
    window
        .hwnd()
        .map(|hwnd| hwnd.0 as isize)
        .map_err(|err| format!("main window hwnd: {err}"))
}

#[cfg(not(windows))]
fn main_window_hwnd(_app: &tauri::AppHandle) -> Result<isize, String> {
    Err("embedded mpv video is not supported on this platform yet".into())
}

async fn on_main_thread<T, F>(app: &tauri::AppHandle, f: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    app.run_on_main_thread(move || {
        let _ = tx.send(f());
    })
    .map_err(|err| err.to_string())?;
    tauri::async_runtime::spawn_blocking(move || rx.recv())
        .await
        .map_err(|err| format!("main thread task failed: {err}"))?
        .map_err(|_| "main thread handler dropped".to_string())?
}

fn video_surface_set_bounds(app: &tauri::AppHandle, bounds: PlayerBounds) -> Result<isize, String> {
    let video_state = app.state::<AppVideoSurface>();
    let mut surface = video_state
        .0
        .lock()
        .map_err(|_| "video surface lock poisoned".to_string())?;
    let wid = ensure_video_surface(app, &mut surface)?;
    if let Some(video) = surface.as_ref() {
        video.set_bounds(bounds.x, bounds.y, bounds.width, bounds.height)?;
        video.show();
    }
    Ok(wid)
}

fn video_surface_hide(app: &tauri::AppHandle) -> Result<(), String> {
    let video_state = app.state::<AppVideoSurface>();
    let surface = video_state
        .0
        .lock()
        .map_err(|_| "video surface lock poisoned".to_string())?;
    if let Some(video) = surface.as_ref() {
        video.hide();
    }
    Ok(())
}

fn ensure_video_surface(
    app: &tauri::AppHandle,
    surface: &mut Option<VideoEmbedSurface>,
) -> Result<isize, String> {
    if let Some(existing) = surface.as_ref() {
        return Ok(existing.wid());
    }
    let host = main_window_hwnd(app)?;
    let embed = VideoEmbedSurface::attach(host)?;
    let wid = embed.wid();
    *surface = Some(embed);
    Ok(wid)
}

fn wire_player_mpv_events(app: &tauri::AppHandle) {
    let handle = app.clone();
    let player_state = app.state::<AppPlayer>();
    let Ok(mut player) = player_state.0.lock() else {
        return;
    };
    player.set_line_handler(move |line| {
        if let Some(event) = parse_mpv_ipc_event_line(line) {
            let _ = handle.emit("player-mpv", &event);
        }
    });
}

fn with_player(
    state: &tauri::State<'_, AppPlayer>,
    action: impl FnOnce(&mut MpvPlayer) -> Result<(), PlayerError>,
) -> Result<(), String> {
    let mut player = state
        .0
        .lock()
        .map_err(|_| "player lock poisoned".to_string())?;
    action(&mut player).map_err(|err| err.to_string())
}

#[tauri::command]
async fn player_load(
    app: tauri::AppHandle,
    url: String,
    start_ms: Option<u64>,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_player(&app.state::<AppPlayer>(), |player| {
            player.load_with_start(&url, start_ms)
        })
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

#[tauri::command]
async fn player_pause(app: tauri::AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_player(&app.state::<AppPlayer>(), player::MediaPlayer::pause)
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

#[tauri::command]
async fn player_resume(app: tauri::AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_player(&app.state::<AppPlayer>(), player::MediaPlayer::resume)
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

#[tauri::command]
async fn player_set_bounds(app: tauri::AppHandle, bounds: PlayerBounds) -> Result<(), String> {
    let app_for_main = app.clone();
    let wid = on_main_thread(&app, move || {
        video_surface_set_bounds(&app_for_main, bounds)
    })
    .await?;

    let app_for_player = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        with_player(&app_for_player.state::<AppPlayer>(), |player| {
            player.set_embed_wid(Some(wid));
            Ok(())
        })
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

#[tauri::command]
async fn player_stop(app: tauri::AppHandle) -> Result<(), String> {
    let app_for_main = app.clone();
    let hide = on_main_thread(&app, move || video_surface_hide(&app_for_main)).await;

    let app_for_player = app.clone();
    let stop = tauri::async_runtime::spawn_blocking(move || {
        with_player(&app_for_player.state::<AppPlayer>(), |player| {
            player.stop_playback()
        })
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?;

    hide.and(stop)
}

#[tauri::command]
async fn player_set_audio(app: tauri::AppHandle, track_id: i64) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_player(&app.state::<AppPlayer>(), |player| {
            player.set_audio_track(track_id)
        })
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

#[tauri::command]
async fn player_set_subtitle(app: tauri::AppHandle, track_id: Option<i64>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_player(&app.state::<AppPlayer>(), |player| {
            player.set_subtitle_track(track_id)
        })
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

#[tauri::command]
async fn player_seek(app: tauri::AppHandle, position_ms: u64) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_player(&app.state::<AppPlayer>(), |player| {
            player.seek_ms(position_ms)
        })
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

fn lan_url_from(ip: Ipv4Addr) -> Option<String> {
    if ip.is_unspecified() || ip.is_loopback() {
        return None;
    }
    Some(format!("http://{}:{}", ip, sidecar::HEALTH_PORT))
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct AppPaths {
    database_path: String,
    log_dir: String,
    media_server_port: u16,
}

fn app_paths_payload(app_data: &std::path::Path, log_dir: &std::path::Path) -> AppPaths {
    AppPaths {
        database_path: app_data.join("media.db").display().to_string(),
        log_dir: log_dir.display().to_string(),
        media_server_port: sidecar::HEALTH_PORT,
    }
}

fn tmdb_api_key_configured_from(value: Option<&str>) -> bool {
    value.is_some_and(|raw| !raw.trim().is_empty())
}

fn tmdb_api_key_configured() -> bool {
    tmdb_api_key_configured_from(std::env::var("TMDB_API_KEY").ok().as_deref())
}

fn open_path_in_file_manager(path: &std::path::Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(path)
            .spawn()
            .map_err(|err| format!("open folder failed: {err}"))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(path)
            .spawn()
            .map_err(|err| format!("open folder failed: {err}"))?;
        return Ok(());
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(path)
            .spawn()
            .map_err(|err| format!("open folder failed: {err}"))?;
        return Ok(());
    }
    #[allow(unreachable_code)]
    // Earlier `cfg` branches return; this Err is only for unsupported targets.
    Err("open folder is not supported on this platform".to_string())
}

#[tauri::command]
#[allow(clippy::needless_pass_by_value)] // `#[tauri::command]` requires owned `AppHandle`.
fn get_app_paths(app: tauri::AppHandle) -> Result<AppPaths, String> {
    let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let log_dir = app.path().app_log_dir().map_err(|e| e.to_string())?;
    Ok(app_paths_payload(&app_data, &log_dir))
}

#[tauri::command]
#[allow(clippy::needless_pass_by_value)] // `#[tauri::command]` requires owned `AppHandle`.
fn get_desktop_app_version(app: tauri::AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
fn is_tmdb_api_key_configured() -> bool {
    tmdb_api_key_configured()
}

#[tauri::command]
#[allow(clippy::needless_pass_by_value)] // `#[tauri::command]` requires owned `AppHandle`.
fn open_log_folder(app: tauri::AppHandle) -> Result<(), String> {
    let log_dir = app.path().app_log_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&log_dir).map_err(|e| e.to_string())?;
    open_path_in_file_manager(&log_dir)
}

fn detect_lan_ipv4() -> Option<String> {
    use std::net::{IpAddr, UdpSocket};
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("192.168.1.1:9").ok()?;
    let addr = socket.local_addr().ok()?;
    let IpAddr::V4(ip) = addr.ip() else {
        return None;
    };
    lan_url_from(ip)
}

#[tauri::command]
fn get_lan_address() -> Option<String> {
    detect_lan_ipv4()
}

#[tauri::command]
#[allow(clippy::needless_pass_by_value)] // `#[tauri::command]` requires owned `AppHandle`.
fn get_sidecar_startup(app: tauri::AppHandle) -> Result<sidecar::SidecarStartupStatus, String> {
    let sidecar_state = app.state::<AppSidecar>();
    let manager = sidecar_state
        .0
        .lock()
        .map_err(|_| "sidecar lock poisoned".to_string())?;
    Ok(manager.startup.clone())
}

#[tauri::command]
async fn get_lan_enabled(app: tauri::AppHandle) -> Result<bool, String> {
    let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let snapshot = {
        let sidecar_state = app.state::<AppSidecar>();
        let manager = sidecar_state
            .0
            .lock()
            .map_err(|_| "sidecar lock poisoned".to_string())?;
        sidecar::snapshot_effective_lan(&app_data, &manager)
    };
    tauri::async_runtime::spawn_blocking(move || {
        sidecar::effective_lan_enabled_from_snapshot(
            &snapshot,
            sidecar::probe_managed_lan_from_health,
        )
    })
    .await
    .map_err(|err| format!("LAN status task failed: {err}"))
}

fn validate_lan_toggle_before_blocking(
    phase: sidecar::SidecarStartupPhase,
    external_server: bool,
) -> Result<(), String> {
    sidecar::set_lan_enabled_precheck(phase, external_server)
        .map_err(std::string::ToString::to_string)
}

fn set_sidecar_startup_failed(app: &tauri::AppHandle, message: String) {
    let sidecar_state = app.state::<AppSidecar>();
    let lock = sidecar_state.0.lock();
    let Ok(mut manager) = lock else {
        return;
    };
    manager.startup = sidecar::SidecarStartupStatus::failed(message);
    sidecar::emit_sidecar_startup(app, &manager.startup);
}

#[allow(clippy::needless_pass_by_value)] // Called from async command after cloning `AppHandle` for blocking work.
fn set_lan_enabled_blocking(
    app: tauri::AppHandle,
    enabled: bool,
    previous_effective_lan: bool,
) -> Result<(), String> {
    let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let db_path = app_data.join("media.db");

    let external_server = {
        let sidecar_state = app.state::<AppSidecar>();
        let manager = sidecar_state
            .0
            .lock()
            .map_err(|_| "sidecar lock poisoned".to_string())?;
        validate_lan_toggle_before_blocking(manager.startup.phase, manager.external_server)?;
        manager.external_server
    };

    let app_for_kill = app.clone();
    let child = match sidecar::restart_managed_media_server_for_lan(
        external_server,
        previous_effective_lan,
        enabled,
        move || {
            let sidecar_state = app_for_kill.state::<AppSidecar>();
            let Ok(mut manager) = sidecar_state.0.lock() else {
                return;
            };
            if let Some(mut child) = manager.child.take() {
                child.kill();
            }
        },
        |lan| sidecar::respawn_media_server(&app, &db_path, lan),
    ) {
        Ok(child) => child,
        Err(failure) => {
            let message = failure.to_string();
            if let Some(restored) = failure.restored_child {
                let sidecar_state = app.state::<AppSidecar>();
                let Ok(mut manager) = sidecar_state.0.lock() else {
                    set_sidecar_startup_failed(&app, message.clone());
                    return Err(message);
                };
                manager.set_child(restored);
                manager.external_server = false;
                manager.startup = sidecar::SidecarStartupStatus::ready_managed();
                manager.keep_alive = true;
                sidecar::emit_sidecar_startup(&app, &manager.startup);
            } else {
                set_sidecar_startup_failed(&app, message.clone());
            }
            return Err(message);
        }
    };

    let sidecar_state = app.state::<AppSidecar>();
    let mut manager = sidecar_state
        .0
        .lock()
        .map_err(|_| "sidecar lock poisoned".to_string())?;
    let persisted = sidecar::track_managed_child_persist_lan_pref_then_emit(
        &mut manager,
        child,
        || sidecar::write_lan_enabled(&app_data, enabled),
        |status| sidecar::emit_sidecar_startup(&app, status),
    );
    persisted.map_err(|e| sidecar::lan_pref_persist_user_error(enabled, &e))
}

#[tauri::command]
async fn set_lan_enabled(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;

    let (snapshot, phase, external_server) = {
        let sidecar_state = app.state::<AppSidecar>();
        let manager = sidecar_state
            .0
            .lock()
            .map_err(|_| "sidecar lock poisoned".to_string())?;
        (
            sidecar::snapshot_effective_lan(&app_data, &manager),
            manager.startup.phase,
            manager.external_server,
        )
    };

    let saved_pref = snapshot.pref;
    let current_effective = tauri::async_runtime::spawn_blocking(move || {
        sidecar::managed_lan_rollback_mode(&snapshot, sidecar::probe_managed_lan_from_health())
    })
    .await
    .map_err(|err| format!("LAN status task failed: {err}"))?;

    if enabled == current_effective {
        if sidecar::pref_write_needed(saved_pref, enabled, current_effective) {
            sidecar::write_lan_enabled(&app_data, enabled)
                .map_err(|err| sidecar::lan_pref_persist_user_error(enabled, &err))?;
        }
        return Ok(());
    }

    sidecar::set_lan_enabled_precheck(phase, external_server)
        .map_err(std::string::ToString::to_string)?;

    let app_for_task = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        set_lan_enabled_blocking(app_for_task, enabled, current_effective)
    })
    .await
    .map_err(|err| format!("LAN toggle task failed: {err}"))?
}

fn apply_sidecar_attach(
    app: &tauri::AppHandle,
    attach: Result<sidecar::SidecarAttach, sidecar::SidecarError>,
) {
    let sidecar_state = app.state::<AppSidecar>();
    let Ok(mut manager) = sidecar_state.0.lock() else {
        return;
    };
    match attach {
        Ok(sidecar::SidecarAttach::Managed(child)) => {
            manager.set_child(child);
            manager.external_server = false;
            manager.startup = sidecar::SidecarStartupStatus::ready_managed();
            manager.keep_alive = true;
        }
        Ok(sidecar::SidecarAttach::External) => {
            manager.external_server = true;
            manager.startup = sidecar::SidecarStartupStatus::ready_external();
            manager.keep_alive = true;
            log::info!(
                "reusing existing media-server on 127.0.0.1:{}",
                sidecar::HEALTH_PORT
            );
        }
        Err(err) => {
            manager.startup = sidecar::SidecarStartupStatus::failed(err.to_string());
            log::error!("media-server sidecar: {err}");
        }
    }
    sidecar::emit_sidecar_startup(app, &manager.startup);
}

fn start_sidecar_attach(app: tauri::AppHandle, db_path: PathBuf, lan_enabled: bool) {
    sidecar::attach_media_server_in_background(app, db_path, lan_enabled, |app, result| {
        apply_sidecar_attach(app, result);
    });
}

#[tauri::command]
async fn retry_sidecar_startup(app: tauri::AppHandle) -> Result<(), String> {
    let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let db_path = app_data.join("media.db");
    let lan_enabled = sidecar::read_lan_enabled(&app_data);
    {
        let sidecar_state = app.state::<AppSidecar>();
        let mut manager = sidecar_state
            .0
            .lock()
            .map_err(|_| "sidecar lock poisoned".to_string())?;
        sidecar::retry_sidecar_startup_precheck(manager.startup.phase)
            .map_err(std::string::ToString::to_string)?;
        manager.startup = sidecar::SidecarStartupStatus::starting();
        sidecar::emit_sidecar_startup(&app, &manager.startup);
    }
    start_sidecar_attach(app, db_path, lan_enabled);
    Ok(())
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn quit_app(app: &tauri::AppHandle) {
    if let Ok(mut manager) = app.state::<AppSidecar>().0.lock() {
        manager.keep_alive = false;
        let _ = manager.handle_close_requested();
    }
    app.exit(0);
}

/// # Panics
///
/// If the Tauri application fails to build.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
#[allow(clippy::too_many_lines)] // One builder wires tray, sidecar, and player for the desktop shell.
#[allow(clippy::panic)] // Fatal misconfiguration during startup; user cannot recover without a fix.
pub fn run() {
    let app = match tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .manage(AppPlayer(Mutex::new(desktop_player(
            sidecar::bundled_dir().as_deref(),
        ))))
        .manage(AppVideoSurface(Mutex::new(None)))
        .manage(AppSidecar(Mutex::new(SidecarManager::empty(true))))
        .invoke_handler(tauri::generate_handler![
            player_load,
            player_pause,
            player_resume,
            player_seek,
            player_set_audio,
            player_set_subtitle,
            player_set_bounds,
            player_stop,
            get_app_paths,
            get_desktop_app_version,
            get_lan_address,
            get_lan_enabled,
            get_sidecar_startup,
            is_tmdb_api_key_configured,
            open_log_folder,
            retry_sidecar_startup,
            set_lan_enabled
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let action = match window.state::<AppSidecar>().0.lock() {
                    Ok(mut manager) => manager.handle_close_requested(),
                    Err(_) => CloseAction::Exit,
                };
                match action {
                    CloseAction::Hide => {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                    CloseAction::Exit => {}
                }
            }
        })
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            let show_item = MenuItemBuilder::with_id("show", "Show Plix TV").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit").build(app)?;
            let menu = MenuBuilder::new(app)
                .items(&[&show_item, &quit_item])
                .build()?;

            let icon = app
                .default_window_icon()
                .cloned()
                .ok_or_else(|| "missing default window icon for tray".to_string())?;

            let _tray = TrayIconBuilder::with_id("plix-tray")
                .icon(icon)
                .menu(&menu)
                .tooltip("Plix TV")
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => show_main_window(app),
                    "quit" => quit_app(app),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .build(app)?;

            let app_data: PathBuf = app.path().app_data_dir().map_err(|e| e.to_string())?;
            std::fs::create_dir_all(&app_data).map_err(|e| e.to_string())?;
            let db_path = app_data.join("media.db");
            let updates_dir = sidecar::updates_dir_for_db(&db_path);
            let lan_enabled = sidecar::read_lan_enabled(&app_data);

            if let Ok(bundled_tv_dir) = app
                .path()
                .resolve("bundled-updates/android-tv", BaseDirectory::Resource)
            {
                match tv_update::sync_bundled_android_tv(&bundled_tv_dir, &updates_dir) {
                    Ok(tv_update::SyncOutcome::Installed) => {
                        log::info!(
                            "installed bundled Android TV OTA files into {}",
                            updates_dir.display()
                        );
                    }
                    Ok(tv_update::SyncOutcome::SkippedNewerPresent) => {
                        log::info!(
                            "kept newer Android TV OTA files already in {}",
                            updates_dir.display()
                        );
                    }
                    Ok(tv_update::SyncOutcome::SkippedNoBundle) => {}
                    Err(err) => log::warn!("android-tv bundled update sync failed: {err}"),
                }
            }

            wire_player_mpv_events(app.handle());

            {
                let sidecar_state = app.state::<AppSidecar>();
                let mut manager = sidecar_state
                    .0
                    .lock()
                    .map_err(|_| "sidecar lock poisoned")?;
                manager.startup = sidecar::SidecarStartupStatus::starting();
            }
            start_sidecar_attach(app.handle().clone(), db_path, lan_enabled);

            Ok(())
        })
        .build(tauri::generate_context!())
    {
        Ok(app) => app,
        Err(err) => panic!("error while building tauri application: {err}"),
    };
    app.run(|app, event| {
        if let tauri::RunEvent::Exit = event {
            if let Ok(mut player) = app.state::<AppPlayer>().0.lock() {
                player.shutdown();
            }
            let _ = app.state::<AppVideoSurface>().0.lock().map(|mut surface| {
                *surface = None;
            });
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    use std::net::Ipv4Addr;

    #[test]
    fn lan_url_from_rejects_loopback() {
        assert!(super::lan_url_from(Ipv4Addr::LOCALHOST).is_none());
    }

    #[test]
    fn lan_url_from_rejects_unspecified() {
        assert!(super::lan_url_from(Ipv4Addr::UNSPECIFIED).is_none());
    }

    #[test]
    fn lan_url_from_builds_url_for_lan_ip() {
        assert_eq!(
            super::lan_url_from(Ipv4Addr::new(192, 168, 1, 5)),
            Some(format!("http://192.168.1.5:{}", sidecar::HEALTH_PORT))
        );
    }

    #[test]
    fn app_paths_payload_includes_database_and_port() {
        let root = std::path::PathBuf::from("/data/plix");
        let logs = std::path::PathBuf::from("/data/plix/logs");
        let payload = super::app_paths_payload(&root, &logs);
        assert_eq!(payload.media_server_port, sidecar::HEALTH_PORT);
        assert!(payload.database_path.ends_with("media.db"));
        assert_eq!(payload.log_dir, logs.display().to_string());
    }

    #[test]
    fn tmdb_key_configured_reflects_trimmed_env_value() {
        assert!(!super::tmdb_api_key_configured_from(None));
        assert!(!super::tmdb_api_key_configured_from(Some("   ")));
        assert!(super::tmdb_api_key_configured_from(Some(" secret ")));
    }

    #[test]
    fn validate_lan_toggle_before_blocking_rejects_starting_phase() {
        let err = super::validate_lan_toggle_before_blocking(
            sidecar::SidecarStartupPhase::Starting,
            false,
        )
        .expect_err("starting must be rejected under lock");
        assert!(err.contains("still starting"));
    }

    #[test]
    fn effective_lan_snapshot_ignores_health_probe_while_sidecar_is_starting() {
        use sidecar::{EffectiveLanSnapshot, SidecarStartupPhase};
        let snapshot = EffectiveLanSnapshot {
            pref: true,
            external_server: false,
            phase: SidecarStartupPhase::Starting,
        };
        assert!(sidecar::effective_lan_enabled_from_snapshot(
            &snapshot,
            || Some(false)
        ));
    }

    #[test]
    fn desktop_player_uses_the_bundled_mpv_binary() {
        let dir = std::env::temp_dir().join(format!("plix-desktop-player-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("temp dir");
        let mpv = dir.join("mpv.exe");
        std::fs::write(&mpv, b"mpv").expect("write mpv");
        let player = desktop_player(Some(&dir));
        assert_eq!(player.program(), mpv.as_path());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
