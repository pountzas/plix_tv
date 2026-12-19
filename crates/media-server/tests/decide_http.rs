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
use std::path::Path;
use std::sync::Arc;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{
    AudioStream, FakeProbe, HwAccel, LibraryKind, Probe, ProbeError, ProbeResult, VideoStream,
};
use media_db::{insert_library, LibraryRecord};
use media_server::{app, AppState, FakeFfmpeg};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

mod common;
use common::local;

async fn test_state() -> AppState {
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
    state.ffmpeg = Arc::new(FakeFfmpeg::new());
    state
}

fn fixture_path() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/tiny.bin")
}

fn hevc_probe() -> ProbeResult {
    ProbeResult {
        container: "mkv".to_string(),
        duration_ms: None,
        video: vec![VideoStream {
            index: 0,
            codec: "hevc".to_string(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "aac".to_string(),
            language: None,
            channels: None,
        }],
        subtitles: Vec::new(),
    }
}

#[tokio::test]
async fn session_hevc_becomes_transcode() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));

    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-1".to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: "/media/movies".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");

    let path = fixture_path();
    assert!(path.is_file(), "fixture missing: {}", path.display());
    sqlx::query(
        "INSERT INTO media_files (id, library_id, path, movie_id, episode_id) VALUES (?, ?, ?, NULL, NULL)",
    )
    .bind("hevc-1")
    .bind("lib-1")
    .bind(path.to_str().expect("utf8 path"))
    .execute(&state.pool)
    .await
    .expect("insert media_files");

    let response = app(state)
        .oneshot(
            local(Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"hevc-1","mediaKind":"movie","clientCapabilities":{"video":["h264"],"audio":["aac"],"containers":["mp4"],"maxWidth":1920,"hdr":[]}}"#,
                ))
                .unwrap()),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    assert_eq!(body["mode"], "transcode");
    assert_eq!(body["videoEncoder"], "libx264");
    let url = body["url"].as_str().expect("url");
    assert!(
        url.starts_with("/transcode/"),
        "url should start with /transcode/, got {url}"
    );
    let session_id = body["sessionId"].as_str().expect("sessionId");
    assert_eq!(url, format!("/transcode/{session_id}/master.m3u8"));
}

struct FailingProbe;

impl Probe for FailingProbe {
    fn probe(&self, _path: &Path) -> Result<ProbeResult, ProbeError> {
        Err(ProbeError::Ffprobe("missing".into()))
    }
}

#[tokio::test]
async fn session_hevc_nvenc_reports_h264_nvenc() {
    let mut state = test_state().await;
    state.hw_accel = HwAccel::Nvenc;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    seed_like(&state, "hevc-1").await;

    let response = app(state)
        .oneshot(
            local(Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"hevc-1","mediaKind":"movie","clientCapabilities":{"video":["h264"],"audio":["aac"],"containers":["mp4"],"hwAccel":"nvenc"}}"#,
                ))
                .unwrap()),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    assert_eq!(body["mode"], "transcode");
    assert_eq!(body["videoEncoder"], "h264_nvenc");
}

#[tokio::test]
async fn probe_failure_falls_back_to_direct_play() {
    let mut state = test_state().await;
    state.probe = Arc::new(FailingProbe);
    seed_like(&state, "hevc-1").await;
    let response = app(state)
        .oneshot(
            local(Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"hevc-1","mediaKind":"movie","clientCapabilities":{"video":["h264"],"audio":["aac"],"containers":["mp4"]}}"#,
                ))
                .unwrap()),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(body["mode"], "direct_play");
    assert_eq!(body["url"], "/stream/hevc-1");
}

#[tokio::test]
async fn unknown_capability_field_is_bad_request() {
    let state = test_state().await;
    seed_like(&state, "hevc-1").await;
    let response = app(state)
        .oneshot(
            local(Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"hevc-1","mediaKind":"movie","clientCapabilities":{"video":["h264"],"subtitles":[]}}"#,
                ))
                .unwrap()),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

async fn seed_like(state: &AppState, media_id: &str) {
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-1".into(),
            name: "Films".into(),
            kind: LibraryKind::Movies,
            path: "/media/movies".into(),
            hidden: false,
        },
    )
    .await
    .expect("library");
    let path = fixture_path();
    sqlx::query(
        "INSERT INTO media_files (id, library_id, path, movie_id, episode_id) VALUES (?, ?, ?, NULL, NULL)",
    )
    .bind(media_id)
    .bind("lib-1")
    .bind(path.to_str().expect("utf8"))
    .execute(&state.pool)
    .await
    .expect("file");
}
