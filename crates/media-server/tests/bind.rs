use std::net::{IpAddr, Ipv4Addr, SocketAddr};

use media_server::{connect_pool, loopback_addr, serve};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tempfile::TempDir;

async fn temp_pool() -> (SqlitePool, TempDir) {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
    let options = SqliteConnectOptions::new()
        .filename(&db_path)
        .create_if_missing(true);
    let pool = SqlitePool::connect_with(options)
        .await
        .expect("connect sqlite");
    sqlx::migrate!("../media-db/migrations")
        .run(&pool)
        .await
        .expect("migrate");
    (pool, dir)
}

#[test]
fn loopback_addr_is_127_0_0_1_port_32400() {
    let addr = loopback_addr();
    assert_eq!(addr.ip(), IpAddr::V4(Ipv4Addr::LOCALHOST));
    assert_eq!(addr.port(), 32400);
}

#[tokio::test]
async fn serve_refuses_non_loopback_bind() {
    let (pool, _dir) = temp_pool().await;
    let err = serve(pool, SocketAddr::from(([0, 0, 0, 0], 32401)))
        .await
        .expect_err("non-loopback bind must fail");
    assert!(
        err.to_string().contains("non-loopback"),
        "unexpected error: {err}"
    );
}

#[tokio::test]
async fn connect_pool_runs_migrations() {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("nested/media.db");
    let pool = connect_pool(&db_path).await.expect("connect_pool");
    let tables: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'media_files'",
    )
    .fetch_one(&pool)
    .await
    .expect("count media_files table");
    assert_eq!(tables.0, 1);
}
