//! Environment:
//!
//! * `PLIX_DB_PATH` — sqlite file. Defaults to `media.db`.
//! * `PLIX_UPDATES_DIR` — OTA manifests and APKs. Defaults to `updates/` beside `PLIX_DB_PATH`.
//! * `PLIX_LAN_ENABLED` — `1` or `true` serves LAN over HTTPS on the chosen interface.
//! * `PLIX_LAN_BIND` — optional IPv4 for the LAN HTTPS listener (defaults to detected LAN IP).
//! * `PLIX_GREEK_FREE_TV_REFRESH_SECS` — periodic Greek free TV catalog refresh interval in seconds
//!   (default `21600`; `0` disables the background job).
//! * `TMDB_API_KEY` — TMDB v4 API Read Access Token (the long `eyJ…` JWT).
//!   The short v3 API key is rejected with HTTP 401 and posters stay empty.
//!   Do not commit this value.

use std::path::PathBuf;

use media_server::{
    api_key_from_env, connect_pool, default_lan_bind_host, parse_greek_free_tv_refresh_secs,
    parse_lan_enabled, poster_dir_for, serve, thumbnails_dir_for, updates_dir_for, ServerConfig,
};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("warn"))
        .try_init()
        .ok();
    let db_path =
        PathBuf::from(std::env::var("PLIX_DB_PATH").unwrap_or_else(|_| "media.db".into()));
    let lan_enabled = parse_lan_enabled(std::env::var("PLIX_LAN_ENABLED").ok().as_deref());
    let lan_bind_host = if lan_enabled {
        let from_env = std::env::var("PLIX_LAN_BIND")
            .ok()
            .filter(|value| !value.trim().is_empty());
        let host = from_env.or_else(default_lan_bind_host).ok_or_else(|| {
            anyhow::anyhow!(
                "PLIX_LAN_ENABLED is set but no LAN IPv4 was detected; set PLIX_LAN_BIND"
            )
        })?;
        Some(host)
    } else {
        None
    };
    let updates_dir = std::env::var("PLIX_UPDATES_DIR")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .map(PathBuf::from)
        .or_else(|| Some(updates_dir_for(&db_path)));
    let cfg = ServerConfig {
        bind_host: "127.0.0.1".into(),
        lan_bind_host,
        port: 32400,
        lan_enabled,
        poster_dir: Some(poster_dir_for(&db_path)),
        thumbnails_dir: Some(thumbnails_dir_for(&db_path)),
        updates_dir,
        tmdb_api_key: api_key_from_env(),
        lan_tls_dir: None,
        db_path: Some(db_path.clone()),
        greek_free_tv_refresh_secs: parse_greek_free_tv_refresh_secs(
            std::env::var("PLIX_GREEK_FREE_TV_REFRESH_SECS")
                .ok()
                .as_deref(),
        ),
    };
    let pool = connect_pool(db_path.as_path()).await?;
    serve(pool, cfg).await
}
