mod player;
mod sidecar;

use std::path::PathBuf;
use std::sync::Mutex;

use player::{FakePlayer, MediaPlayer, PlayerError};
use tauri::Manager;

struct AppPlayer(Mutex<FakePlayer>);

#[tauri::command]
fn player_load(state: tauri::State<'_, AppPlayer>, url: String) -> Result<(), String> {
    state
        .0
        .lock()
        .map_err(|_| "player lock poisoned".to_string())?
        .load(&url)
        .map_err(|e: PlayerError| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(AppPlayer(Mutex::new(FakePlayer::new())))
        .invoke_handler(tauri::generate_handler![player_load])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            let db_path: PathBuf = app
                .path()
                .app_data_dir()
                .map_err(|e| e.to_string())?
                .join("media.db");
            if let Some(parent) = db_path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }

            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if let Err(err) = sidecar::spawn_media_server(&handle, &db_path) {
                    log::error!("media-server sidecar: {err}");
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
