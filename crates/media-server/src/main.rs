use std::path::PathBuf;

use media_server::{connect_pool, loopback_addr, serve};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let db_path = std::env::var("PLIX_DB_PATH").unwrap_or_else(|_| "media.db".into());
    let pool = connect_pool(PathBuf::from(db_path).as_path()).await?;
    serve(pool, loopback_addr()).await
}
