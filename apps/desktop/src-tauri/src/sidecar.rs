use std::net::TcpStream;
use std::path::Path;
use std::time::Duration;

use tauri::AppHandle;
use tauri_plugin_shell::ShellExt;
use thiserror::Error;

pub const SIDECAR_NAME: &str = "media-server";
pub const HEALTH_HOST: &str = "127.0.0.1";
pub const HEALTH_PORT: u16 = 32400;

#[derive(Debug, Error)]
pub enum SidecarError {
    #[error("sidecar spawn failed: {0}")]
    Spawn(String),
    #[error("sidecar did not become ready: {0}")]
    NotReady(String),
}

pub fn wait_for_health(timeout: Duration) -> Result<(), SidecarError> {
    let deadline = std::time::Instant::now() + timeout;
    while std::time::Instant::now() < deadline {
        if TcpStream::connect((HEALTH_HOST, HEALTH_PORT)).is_ok() {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Err(SidecarError::NotReady(format!(
        "no listener on {HEALTH_HOST}:{HEALTH_PORT}"
    )))
}

pub fn spawn_media_server(app: &AppHandle, db_path: &Path) -> Result<(), SidecarError> {
    let db_path = db_path
        .to_str()
        .ok_or_else(|| SidecarError::Spawn("database path is not UTF-8".into()))?
        .to_string();

    app.shell()
        .sidecar(SIDECAR_NAME)
        .map_err(|e| SidecarError::Spawn(e.to_string()))?
        .env("PLIX_DB_PATH", db_path)
        .spawn()
        .map_err(|e| SidecarError::Spawn(e.to_string()))?;

    wait_for_health(Duration::from_secs(15))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn health_host_is_loopback_only() {
        assert_eq!(HEALTH_HOST, "127.0.0.1");
    }
}
