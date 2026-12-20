#![allow(clippy::unwrap_used, clippy::expect_used)]
use media_core::LibraryKind;
use media_db::{insert_library, list_greek_free_tv_enabled_channels, LibraryRecord};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tempfile::TempDir;

async fn migrated_pool() -> (SqlitePool, TempDir) {
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("media.db");
    let pool = SqlitePool::connect_with(
        SqliteConnectOptions::new()
            .filename(&db_path)
            .create_if_missing(true),
    )
    .await
    .expect("connect");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("migrate");
    (pool, dir)
}

#[tokio::test]
async fn migration_016_stores_greek_free_tv_channels() {
    let (pool, _dir) = migrated_pool().await;
    let library_id = "lib-gftv-m16".to_string();
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "GR".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["mega", "ertflix"])
        .await
        .expect("channels");
    let channels = list_greek_free_tv_enabled_channels(&pool, &library_id)
        .await
        .expect("list");
    assert_eq!(channels, vec!["ertflix".to_string(), "mega".to_string()]);
}

#[tokio::test]
async fn replace_channels_deduplicates_case_insensitive_ids() {
    let (pool, _dir) = migrated_pool().await;
    let library_id = "lib-gftv-dedupe".to_string();
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "GR".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["mega", "MEGA"])
        .await
        .expect("channels");
    let channels = list_greek_free_tv_enabled_channels(&pool, &library_id)
        .await
        .expect("list");
    assert_eq!(channels, vec!["mega".to_string()]);
}
