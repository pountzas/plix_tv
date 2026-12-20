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
use std::path::PathBuf;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use std::sync::Arc;

use media_core::{
    encode_path_segment, stable_media_file_id, stable_movie_id, AudioStream, FakeProbe,
    LibraryKind, ProbeResult, SubtitleStream, VideoStream,
};
use media_db::{get_media_info, insert_library, LibraryRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

mod common;
use common::local;

async fn test_state() -> AppState {
    test_state_with_probe(Arc::new(FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    })))
    .await
}

async fn test_state_with_probe(probe: Arc<dyn media_core::Probe + Send + Sync>) -> AppState {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);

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
    let mut state = AppState::new(pool);
    state.probe = probe;
    state
}

fn movies_fixture_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../media-core/tests/fixtures/lib/Movies")
}

#[tokio::test]
async fn post_scan_upserts_movies_and_media_files_for_playback() {
    let state = test_state().await;
    let library_id = "lib-movies".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Movies".to_string(),
            kind: LibraryKind::Movies,
            path: movies_fixture_path().to_string_lossy().into_owned(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");

    let scan_response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(scan_response.status(), StatusCode::OK);

    let movie_id = stable_movie_id(&library_id, "Heat", Some(1995));
    let movies_response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri("/api/movies")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(movies_response.status(), StatusCode::OK);
    let movies: serde_json::Value = serde_json::from_slice(
        &movies_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("movies json");
    assert_eq!(movies[0]["id"], movie_id);
    assert!(movies[0]["posterUrl"].is_null());

    let file_id: String =
        sqlx::query_scalar("SELECT id FROM media_files WHERE movie_id = ? LIMIT 1")
            .bind(&movie_id)
            .fetch_one(&state.pool)
            .await
            .expect("scanned media file");

    let session_response = app(state)
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(format!(
                    r#"{{"mediaId":"{movie_id}","mediaKind":"movie"}}"#
                )))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(session_response.status(), StatusCode::OK);
    let session: serde_json::Value = serde_json::from_slice(
        &session_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("session json");
    assert_eq!(session["mode"], "direct_play");
    assert_eq!(
        session["url"],
        format!("/stream/{}", encode_path_segment(&file_id)),
        "playback should stream the resolved media_files.id, not the title id"
    );
}

#[tokio::test]
async fn post_scan_persists_duration_and_stream_rows() {
    let probe = Arc::new(FakeProbe::new(ProbeResult {
        container: "mkv".to_string(),
        duration_ms: Some(10_200_000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".to_string(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "ac3".to_string(),
            language: Some("eng".to_string()),
            channels: Some(6),
        }],
        subtitles: vec![SubtitleStream {
            index: 2,
            codec: "subrip".to_string(),
            language: Some("ell".to_string()),
        }],
    }));
    let state = test_state_with_probe(probe).await;
    let library_id = "lib-movies".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Movies".to_string(),
            kind: LibraryKind::Movies,
            path: movies_fixture_path().to_string_lossy().into_owned(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");

    let scan_response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(scan_response.status(), StatusCode::OK);

    let heat_path = movies_fixture_path().join("Heat (1995).mkv");
    let file_id = stable_media_file_id(&library_id, &heat_path.to_string_lossy());
    let info = get_media_info(&state.pool, &file_id)
        .await
        .expect("get media info")
        .expect("media info");
    assert_eq!(info.duration_ms, Some(10_200_000));
    assert_eq!(info.video.len(), 1);
    assert_eq!(info.audio[0].channels, Some(6));
    assert_eq!(info.subtitles.len(), 1);
}

#[tokio::test]
async fn post_scan_music_library_returns_track_count() {
    let state = test_state().await;
    let dir = tempfile::tempdir().expect("tempdir");
    let nested = dir.path().join("Radiohead");
    std::fs::create_dir_all(&nested).expect("dir");
    std::fs::write(nested.join("01 - Radiohead - Airbag.mp3"), b"a").expect("mp3");
    std::mem::forget(dir);

    let library_id = "lib-music".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Music".to_string(),
            kind: LibraryKind::Music,
            path: nested.parent().expect("parent").display().to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let summary: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("scan json");
    assert_eq!(summary["tracksUpserted"], 1);
}
