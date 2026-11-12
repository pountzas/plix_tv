//! Environment:
//!
//! * `PLIX_DB_PATH` — sqlite file. Defaults to `media.db`.
//! * `PLIX_LAN_ENABLED` — `1` or `true` listens on all interfaces.
//! * `TMDB_API_KEY` — TMDB v4 API Read Access Token (the long `eyJ…` JWT).
//!   The short v3 API key is rejected with HTTP 401 and posters stay empty.
//!   Do not commit this value.

use std::path::PathBuf;

use media_server::{
    api_key_from_env, connect_pool, parse_lan_enabled, poster_dir_for, serve, ServerConfig,
};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let db_path =
        PathBuf::from(std::env::var("PLIX_DB_PATH").unwrap_or_else(|_| "media.db".into()));
    let lan_enabled = parse_lan_enabled(std::env::var("PLIX_LAN_ENABLED").ok().as_deref());
    let cfg = ServerConfig {
        bind_host: "127.0.0.1".into(),
        port: 32400,
        lan_enabled,
        poster_dir: Some(poster_dir_for(&db_path)),
        tmdb_api_key: api_key_from_env(),
    };
    let pool = connect_pool(db_path.as_path()).await?;
    serve(pool, cfg).await
}
