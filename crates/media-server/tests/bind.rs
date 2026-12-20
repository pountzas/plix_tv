#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::panic,
    clippy::too_many_lines,
    clippy::items_after_statements,
    clippy::unreadable_literal,
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss,
    clippy::used_underscore_binding
)] // Integration tests assert HTTP/DB behavior with expect/unwrap and long fixtures.
use std::net::{IpAddr, Ipv4Addr};

use media_server::{
    connect_pool, loopback_addr, parse_lan_enabled, prepare_bind, serve, AppState, ServerConfig,
};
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

#[test]
fn prepare_bind_refuses_non_loopback_when_lan_disabled() {
    let cfg = ServerConfig {
        bind_host: "0.0.0.0".into(),
        lan_bind_host: None,
        port: 32401,
        lan_enabled: false,
        poster_dir: None,
        thumbnails_dir: None,
        tmdb_api_key: None,
        lan_tls_dir: None,
        updates_dir: None,
        db_path: None,
        greek_free_tv_refresh_secs: 0,
    };
    let err = prepare_bind(&cfg).expect_err("non-loopback bind must fail when LAN off");
    assert!(
        err.to_string().contains("non-loopback"),
        "unexpected error: {err}"
    );
}

#[test]
fn prepare_bind_uses_chosen_lan_interface() {
    let cfg = ServerConfig {
        bind_host: "127.0.0.1".into(),
        lan_bind_host: Some("192.168.1.5".into()),
        port: 32400,
        lan_enabled: true,
        poster_dir: None,
        thumbnails_dir: None,
        tmdb_api_key: None,
        lan_tls_dir: None,
        updates_dir: None,
        db_path: None,
        greek_free_tv_refresh_secs: 0,
    };
    let addr = prepare_bind(&cfg).expect("LAN bind must be allowed");
    assert_eq!(addr.to_string(), "192.168.1.5:32400");
}

#[test]
fn prepare_bind_refuses_127_0_0_1_lan_address() {
    let cfg = ServerConfig {
        bind_host: "127.0.0.1".into(),
        lan_bind_host: Some("127.0.0.1".into()),
        port: 32400,
        lan_enabled: true,
        poster_dir: None,
        thumbnails_dir: None,
        tmdb_api_key: None,
        lan_tls_dir: None,
        updates_dir: None,
        db_path: None,
        greek_free_tv_refresh_secs: 0,
    };
    let err = prepare_bind(&cfg).expect_err("127.0.0.1 must fail when LAN on");
    assert!(
        err.to_string().contains("loopback"),
        "unexpected error: {err}"
    );
}

#[test]
fn prepare_bind_refuses_unspecified_lan_address() {
    let cfg = ServerConfig {
        bind_host: "0.0.0.0".into(),
        lan_bind_host: Some("0.0.0.0".into()),
        port: 32400,
        lan_enabled: true,
        poster_dir: None,
        thumbnails_dir: None,
        tmdb_api_key: None,
        lan_tls_dir: None,
        updates_dir: None,
        db_path: None,
        greek_free_tv_refresh_secs: 0,
    };
    let err = prepare_bind(&cfg).expect_err("0.0.0.0 must fail when LAN on");
    assert!(
        err.to_string().contains("unspecified"),
        "unexpected error: {err}"
    );
}

#[test]
fn parse_lan_enabled_accepts_1_and_true() {
    assert!(!parse_lan_enabled(None));
    assert!(parse_lan_enabled(Some("1")));
    assert!(parse_lan_enabled(Some("true")));
    assert!(parse_lan_enabled(Some("TRUE")));
    assert!(!parse_lan_enabled(Some("0")));
    assert!(!parse_lan_enabled(Some("false")));
    assert!(!parse_lan_enabled(Some("")));
}

#[tokio::test]
async fn app_state_lan_enabled_matches_config() {
    let (pool, _dir) = temp_pool().await;
    let cfg_off = ServerConfig::test_loopback(32400);
    let state_off = AppState::from_config(pool.clone(), &cfg_off);
    assert!(!state_off.lan_enabled);

    let cfg_on = ServerConfig::test_lan("192.168.1.5", 32400);
    let state_on = AppState::from_config(pool, &cfg_on);
    assert!(state_on.lan_enabled);
}

#[tokio::test]
async fn serve_refuses_non_loopback_when_lan_disabled() {
    let (pool, _dir) = temp_pool().await;
    let cfg = ServerConfig {
        bind_host: "0.0.0.0".into(),
        lan_bind_host: None,
        port: 32401,
        lan_enabled: false,
        poster_dir: None,
        thumbnails_dir: None,
        tmdb_api_key: None,
        lan_tls_dir: None,
        updates_dir: None,
        db_path: None,
        greek_free_tv_refresh_secs: 0,
    };
    let err = serve(pool, cfg)
        .await
        .expect_err("non-loopback bind must fail when LAN off");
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
