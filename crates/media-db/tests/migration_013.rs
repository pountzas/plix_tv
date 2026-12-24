#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use std::path::Path;

use media_core::LibraryKind;
use media_db::{
    get_library, insert_library, list_movies, set_library_hidden, upsert_movie, LibraryRecord,
    MovieRecord,
};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use sqlx::AssertSqlSafe;
use tokio::fs;

const THROUGH_012: &[&str] = &[
    "001_init.sql",
    "002_devices.sql",
    "003_metadata_music.sql",
    "004_device_capabilities.sql",
    "005_media_info.sql",
    "006_progress_meta.sql",
    "007_device_last_seen.sql",
    "008_library_scans.sql",
    "009_tmdb_ids.sql",
    "010_watch_provider_cache.sql",
    "011_memory_items.sql",
    "012_memory_items_seen_at.sql",
];

async fn apply_sql_file(pool: &SqlitePool, path: &Path) {
    let sql = fs::read_to_string(path)
        .await
        .unwrap_or_else(|e| panic!("read {}: {e}", path.display()));
    let statements: Vec<String> = sql
        .split(';')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .collect();
    for statement in statements {
        let file = path.display().to_string();
        sqlx::query(AssertSqlSafe(statement))
            .execute(pool)
            .await
            .unwrap_or_else(|e| panic!("{file}: {e}"));
    }
}

async fn pool_through_migration_012() -> SqlitePool {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);

    let pool = SqlitePool::connect_with(
        SqliteConnectOptions::new()
            .filename(&db_path)
            .create_if_missing(true),
    )
    .await
    .expect("connect");

    let migrations = Path::new(env!("CARGO_MANIFEST_DIR")).join("migrations");
    for file in THROUGH_012 {
        apply_sql_file(&pool, &migrations.join(file)).await;
    }
    pool
}

#[tokio::test]
async fn migration_013_adds_hidden_default_visible() {
    let pool = pool_through_migration_012().await;

    sqlx::query("INSERT INTO libraries (id, name, kind, path) VALUES (?, ?, ?, ?)")
        .bind("lib-legacy")
        .bind("Films")
        .bind("movies")
        .bind("/media/movies")
        .execute(&pool)
        .await
        .expect("legacy library");

    upsert_movie(
        &pool,
        &MovieRecord {
            id: "movie-legacy".to_string(),
            library_id: "lib-legacy".to_string(),
            title: "Heat".to_string(),
            year: Some(1995),
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("movie");

    let migrations = Path::new(env!("CARGO_MANIFEST_DIR")).join("migrations");
    apply_sql_file(&pool, &migrations.join("013_libraries_hidden.sql")).await;
    apply_sql_file(&pool, &migrations.join("014_pegi_parental.sql")).await;

    let lib = get_library(&pool, "lib-legacy")
        .await
        .expect("get")
        .expect("row");
    assert!(!lib.hidden);

    assert!(set_library_hidden(&pool, "lib-legacy", true)
        .await
        .expect("hide"));
    assert!(
        get_library(&pool, "lib-legacy")
            .await
            .expect("get")
            .expect("row")
            .hidden
    );
    assert_eq!(list_movies(&pool).await.expect("list").len(), 0);

    insert_library(
        &pool,
        &LibraryRecord {
            id: "lib-new".to_string(),
            name: "New".to_string(),
            kind: LibraryKind::Movies,
            path: "/media/new".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
}
