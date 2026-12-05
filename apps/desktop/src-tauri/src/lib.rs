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

#[derive(serde::Deserialize)]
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
    state: tauri::State<'_, AppPlayer>,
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
        with_player(app.state::<AppPlayer>(), |player| {
            player.load_with_start(&url, start_ms)
        })
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

#[tauri::command]
async fn player_pause(app: tauri::AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_player(app.state::<AppPlayer>(), |player| player.pause())
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

#[tauri::command]
async fn player_resume(app: tauri::AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_player(app.state::<AppPlayer>(), |player| player.resume())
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
        with_player(app_for_player.state::<AppPlayer>(), |player| {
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
        with_player(app_for_player.state::<AppPlayer>(), |player| {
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
        with_player(app.state::<AppPlayer>(), |player| {
            player.set_audio_track(track_id)
        })
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

#[tauri::command]
async fn player_set_subtitle(app: tauri::AppHandle, track_id: Option<i64>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_player(app.state::<AppPlayer>(), |player| {
            player.set_subtitle_track(track_id)
        })
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

#[tauri::command]
async fn player_seek(app: tauri::AppHandle, position_ms: u64) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        with_player(app.state::<AppPlayer>(), |player| {
            player.seek_ms(position_ms)
        })
    })
    .await
    .map_err(|err| format!("player task failed: {err}"))?
}

use std::net::Ipv4Addr;

fn lan_url_from(ip: Ipv4Addr) -> Option<String> {
    let _ = ip;
    None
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
fn get_lan_enabled(app: tauri::AppHandle) -> Result<bool, String> {
    let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(sidecar::read_lan_enabled(&app_data))
}

#[tauri::command]
fn set_lan_enabled(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    let app_data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    sidecar::write_lan_enabled(&app_data, enabled).map_err(|e| e.to_string())?;

    let db_path = app_data.join("media.db");
    {
        let sidecar_state = app.state::<AppSidecar>();
        let mut manager = sidecar_state
            .0
            .lock()
            .map_err(|_| "sidecar lock poisoned".to_string())?;
        if let Some(mut child) = manager.child.take() {
            child.kill();
        }
    }

    let child = sidecar::spawn_media_server(&app, &db_path, enabled).map_err(|e| e.to_string())?;
    let sidecar_state = app.state::<AppSidecar>();
    let mut manager = sidecar_state
        .0
        .lock()
        .map_err(|_| "sidecar lock poisoned".to_string())?;
    manager.set_child(child);
    manager.keep_alive = true;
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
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
            get_lan_address,
            get_lan_enabled,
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

            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                match sidecar::spawn_media_server(&handle, &db_path, lan_enabled) {
                    Ok(child) => {
                        if let Ok(mut manager) = handle.state::<AppSidecar>().0.lock() {
                            manager.set_child(child);
                            manager.keep_alive = true;
                        }
                    }
                    Err(err) => {
                        log::error!("media-server sidecar: {err}");
                    }
                }
            });

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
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
        assert!(super::lan_url_from(Ipv4Addr::new(127, 0, 0, 1)).is_none());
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
    fn tmdb_key_configured_when_env_nonempty() {
        std::env::set_var("TMDB_API_KEY", " secret ");
        assert!(super::tmdb_api_key_configured());
        std::env::remove_var("TMDB_API_KEY");
        assert!(!super::tmdb_api_key_configured());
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
