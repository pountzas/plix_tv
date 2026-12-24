#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)]
use media_core::stable_media_file_id;
use media_core::{ProbeResult, VideoStream};
use media_db::{ensure_media_file_migrations, get_media_info, replace_streams_for_file};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use sqlx::AssertSqlSafe;
use std::path::Path;
use tokio::fs;

const THROUGH_014: &[&str] = &[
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
    "013_libraries_hidden.sql",
    "014_pegi_parental.sql",
];

async fn apply_sql_file(pool: &SqlitePool, path: &Path) {
    let sql = fs::read_to_string(path)
        .await
        .unwrap_or_else(|e| panic!("read {}: {e}", path.display()));
    for statement in sql.split(';').map(str::trim).filter(|s| !s.is_empty()) {
        let file = path.display().to_string();
        sqlx::query(AssertSqlSafe(statement.to_string()))
            .execute(pool)
            .await
            .unwrap_or_else(|e| panic!("{file}: {e}"));
    }
}

#[tokio::test]
async fn migration_015_rewrites_legacy_media_file_id() {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
    let pool = SqlitePool::connect_with(
        SqliteConnectOptions::new()
            .filename(&db_path)
            .create_if_missing(true),
    )
    .await
    .expect("connect");

    let migrations = Path::new(env!("CARGO_MANIFEST_DIR")).join("migrations");
    for file in THROUGH_014 {
        apply_sql_file(&pool, &migrations.join(file)).await;
    }

    sqlx::query("INSERT INTO libraries (id, name, kind, path) VALUES (?, ?, ?, ?)")
        .bind("lib-legacy")
        .bind("Films")
        .bind("movies")
        .bind("/media/movies")
        .execute(&pool)
        .await
        .expect("library");

    let movie_id = "movie-legacy";
    sqlx::query("INSERT INTO movies (id, library_id, title, year) VALUES (?, ?, ?, ?)")
        .bind(movie_id)
        .bind("lib-legacy")
        .bind("Heat")
        .bind(1995)
        .execute(&pool)
        .await
        .expect("movie");

    let path = "/media/movies/Heat (1995).mkv".to_string();
    sqlx::query(
        "INSERT INTO media_files (id, library_id, path, movie_id, episode_id) VALUES (?, ?, ?, ?, NULL)",
    )
    .bind(movie_id)
    .bind("lib-legacy")
    .bind(&path)
    .bind(movie_id)
    .execute(&pool)
    .await
    .expect("legacy file");
    replace_streams_for_file(
        &pool,
        movie_id,
        &ProbeResult {
            container: "mkv".into(),
            duration_ms: Some(1000),
            video: vec![VideoStream {
                index: 0,
                codec: "h264".into(),
                width: Some(1920),
                height: Some(1080),
            }],
            audio: vec![],
            subtitles: vec![],
        },
    )
    .await
    .expect("streams");

    apply_sql_file(&pool, &migrations.join("015_media_file_versions.sql")).await;
    ensure_media_file_migrations(&pool).await.expect("rewrite");

    let expected = stable_media_file_id("lib-legacy", &path);
    let info = get_media_info(&pool, &expected)
        .await
        .expect("info")
        .expect("row");
    assert_eq!(info.duration_ms, Some(1000));
    let old = get_media_info(&pool, movie_id).await.expect("old");
    assert!(old.is_none());
}
