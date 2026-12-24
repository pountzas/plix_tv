#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use std::path::Path;

use media_db::{get_movie, get_show, set_movie_tmdb_id_if_null};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use sqlx::AssertSqlSafe;
use tokio::fs;

const THROUGH_008: &[&str] = &[
    "001_init.sql",
    "002_devices.sql",
    "003_metadata_music.sql",
    "004_device_capabilities.sql",
    "005_media_info.sql",
    "006_progress_meta.sql",
    "007_device_last_seen.sql",
    "008_library_scans.sql",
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

async fn pool_through_migration_008() -> SqlitePool {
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
    for file in THROUGH_008 {
        apply_sql_file(&pool, &migrations.join(file)).await;
    }
    pool
}

#[tokio::test]
async fn migration_009_adds_tmdb_id_columns_on_legacy_database() {
    let pool = pool_through_migration_008().await;

    sqlx::query("INSERT INTO libraries (id, name, kind, path) VALUES (?, ?, ?, ?)")
        .bind("lib-legacy")
        .bind("Films")
        .bind("movies")
        .bind("/media/movies")
        .execute(&pool)
        .await
        .expect("library");

    sqlx::query("INSERT INTO movies (id, library_id, title, year) VALUES (?, ?, ?, ?)")
        .bind("movie-legacy")
        .bind("lib-legacy")
        .bind("Heat")
        .bind(1995_i32)
        .execute(&pool)
        .await
        .expect("legacy movie row");

    sqlx::query("INSERT INTO shows (id, library_id, title) VALUES (?, ?, ?)")
        .bind("show-legacy")
        .bind("lib-legacy")
        .bind("The Bear")
        .execute(&pool)
        .await
        .expect("legacy show row");

    let migrations = Path::new(env!("CARGO_MANIFEST_DIR")).join("migrations");
    apply_sql_file(&pool, &migrations.join("009_tmdb_ids.sql")).await;
    apply_sql_file(&pool, &migrations.join("013_libraries_hidden.sql")).await;
    apply_sql_file(&pool, &migrations.join("014_pegi_parental.sql")).await;

    let movie = get_movie(&pool, "movie-legacy")
        .await
        .expect("get")
        .expect("row");
    assert_eq!(movie.tmdb_id, None);
    assert!(set_movie_tmdb_id_if_null(&pool, "movie-legacy", 949)
        .await
        .expect("set"));
    assert_eq!(
        get_movie(&pool, "movie-legacy")
            .await
            .expect("get")
            .expect("row")
            .tmdb_id,
        Some(949)
    );

    assert_eq!(
        get_show(&pool, "show-legacy")
            .await
            .expect("get show")
            .expect("row")
            .tmdb_id,
        None
    );
}
