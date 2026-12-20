#![allow(clippy::expect_used, clippy::unwrap_used)]
use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{stable_media_file_id, LibraryKind};
use media_core::{ProbeResult, VideoStream};
use media_db::{
    insert_library, replace_streams_for_file, upsert_media_file, upsert_movie, LibraryRecord,
    MediaFileRecord, MovieRecord,
};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

mod common;
use common::local;

async fn test_state() -> AppState {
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
    sqlx::migrate!("../media-db/migrations")
        .run(&pool)
        .await
        .expect("migrate");
    media_db::ensure_media_file_migrations(&pool)
        .await
        .expect("media file migration");
    AppState::new(pool)
}

#[tokio::test]
async fn movie_versions_lists_two_files() {
    let state = test_state().await;
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-v".into(),
            name: "Films".into(),
            kind: LibraryKind::Movies,
            path: "/media".into(),
            hidden: false,
        },
    )
    .await
    .expect("library");
    let movie_id = "movie:lib-v:Heat:1995".to_string();
    upsert_movie(
        &state.pool,
        &MovieRecord {
            id: movie_id.clone(),
            library_id: "lib-v".into(),
            title: "Heat".into(),
            year: Some(1995),
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("movie");

    let path_lo = "/media/Heat (1995) 1080p.mkv".to_string();
    let path_hi = "/media/Heat (1995) 2160p.mkv".to_string();
    let id_lo = stable_media_file_id("lib-v", &path_lo);
    let id_hi = stable_media_file_id("lib-v", &path_hi);
    for (id, path, height) in [
        (id_lo.as_str(), path_lo.as_str(), 1080),
        (id_hi.as_str(), path_hi.as_str(), 2160),
    ] {
        upsert_media_file(
            &state.pool,
            &MediaFileRecord {
                id: id.to_string(),
                library_id: "lib-v".into(),
                path: path.to_string(),
                movie_id: Some(movie_id.clone()),
                episode_id: None,
                edition: None,
            },
        )
        .await
        .expect("file");
        replace_streams_for_file(
            &state.pool,
            id,
            &ProbeResult {
                container: "mkv".into(),
                duration_ms: Some(1),
                video: vec![VideoStream {
                    index: 0,
                    codec: "h264".into(),
                    width: Some(1920),
                    height: Some(height),
                }],
                audio: vec![],
                subtitles: vec![],
            },
        )
        .await
        .expect("streams");
    }

    let app = app(state);
    let response = app
        .oneshot(local(
            Request::builder()
                .uri(format!("/api/movies/{movie_id}/versions"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
    let arr = json.as_array().expect("array");
    assert_eq!(arr.len(), 2);
    let ids: Vec<_> = arr
        .iter()
        .filter_map(|v| v.get("id").and_then(|id| id.as_str()))
        .collect();
    assert!(ids.contains(&id_lo.as_str()));
    assert!(ids.contains(&id_hi.as_str()));
}
