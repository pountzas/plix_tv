use std::path::PathBuf;

use media_server::{connect_pool, parse_lan_enabled, serve, ServerConfig};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let db_path = std::env::var("PLIX_DB_PATH").unwrap_or_else(|_| "media.db".into());
    let lan_enabled = parse_lan_enabled(std::env::var("PLIX_LAN_ENABLED").ok().as_deref());
    let cfg = ServerConfig {
        bind_host: "127.0.0.1".into(),
        port: 32400,
        lan_enabled,
    };
    let pool = connect_pool(PathBuf::from(db_path).as_path()).await?;
    serve(pool, cfg).await
}
