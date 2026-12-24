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
use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{AudioStream, FakeProbe, LibraryKind, PlaybackMode, ProbeResult, VideoStream};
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

async fn seed_hevc(state: &AppState) {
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
}

const HEVC_SESSION: &str = r#"{"mediaId":"hevc-1","mediaKind":"movie","clientCapabilities":{"video":["h264"],"audio":["aac"],"containers":["mp4"],"maxWidth":1920,"hdr":[]}}"#;

#[tokio::test]
async fn transcode_session_serves_master_playlist() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    seed_hevc(&state).await;

    let app = app(state);
    let created = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_SESSION))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&created.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    let url = body["url"].as_str().expect("url");

    let playlist = app
        .oneshot(local(
            Request::builder()
                .method("GET")
                .uri(url)
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(playlist.status(), StatusCode::OK);
    let text = String::from_utf8(
        playlist
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes()
            .to_vec(),
    )
    .expect("utf8 playlist");
    assert!(
        text.contains("#EXTM3U"),
        "playlist should contain #EXTM3U, got {text}"
    );
}

#[tokio::test]
async fn master_playlist_waits_for_a_slow_first_segment() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    state.ffmpeg = Arc::new(FakeFfmpeg::with_playlist_delay(Duration::from_secs(2)));
    seed_hevc(&state).await;

    let app = app(state);
    let created = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_SESSION))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&created.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    let url = body["url"].as_str().expect("url");

    let started = Instant::now();
    let playlist = app
        .oneshot(local(
            Request::builder()
                .method("GET")
                .uri(url)
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert!(
        started.elapsed() >= Duration::from_millis(1100),
        "playlist was ready before the old 1s budget, so the wait was not exercised"
    );
    assert_eq!(playlist.status(), StatusCode::OK);
    let text = String::from_utf8(
        playlist
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes()
            .to_vec(),
    )
    .expect("utf8 playlist");
    assert!(
        text.contains("#EXTM3U"),
        "playlist should contain #EXTM3U, got {text}"
    );
}

#[tokio::test]
async fn master_playlist_errors_when_ffmpeg_exits_before_it_exists() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    state.ffmpeg = Arc::new(FakeFfmpeg::exited_before_playlist());
    seed_hevc(&state).await;

    let app = app(state);
    let created = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_SESSION))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&created.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    let url = body["url"].as_str().expect("url");

    let started = Instant::now();
    let playlist = app
        .oneshot(local(
            Request::builder()
                .method("GET")
                .uri(url)
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(playlist.status(), StatusCode::INTERNAL_SERVER_ERROR);
    assert!(
        started.elapsed() < Duration::from_secs(2),
        "early ffmpeg exit should fail without waiting out the playlist budget"
    );
    let text = String::from_utf8(
        playlist
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes()
            .to_vec(),
    )
    .expect("utf8 body");
    assert!(
        text.contains("ffmpeg exited"),
        "exit should be recorded on the response, got {text}"
    );
}

#[tokio::test]
async fn master_playlist_serves_playlist_when_ffmpeg_already_finished() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    state.ffmpeg = Arc::new(FakeFfmpeg::exited_after_playlist());
    seed_hevc(&state).await;

    let app = app(state);
    let created = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_SESSION))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&created.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    let url = body["url"].as_str().expect("url");

    let playlist = app
        .oneshot(local(
            Request::builder()
                .method("GET")
                .uri(url)
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(playlist.status(), StatusCode::OK);
    let text = String::from_utf8(
        playlist
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes()
            .to_vec(),
    )
    .expect("utf8 playlist");
    assert!(
        text.contains("#EXTM3U"),
        "playlist should contain #EXTM3U, got {text}"
    );
}

#[tokio::test]
async fn master_playlist_is_not_found_when_session_stops_during_wait() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    let fake = Arc::new(FakeFfmpeg::running_without_output());
    state.ffmpeg = fake.clone();
    seed_hevc(&state).await;

    let app = app(state);
    let created = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_SESSION))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&created.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    let session_id = body["sessionId"].as_str().expect("sessionId").to_string();
    let url = body["url"].as_str().expect("url").to_string();

    let started = Instant::now();
    let app_for_get = app.clone();
    let pending = tokio::spawn(async move {
        app_for_get
            .oneshot(local(
                Request::builder()
                    .method("GET")
                    .uri(url)
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .unwrap()
    });
    let deadline = Instant::now() + Duration::from_secs(2);
    while fake.status_checks() == 0 {
        assert!(
            Instant::now() < deadline,
            "playlist wait never polled ffmpeg"
        );
        tokio::time::sleep(Duration::from_millis(10)).await;
    }

    let deleted = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/playback/session/{session_id}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(deleted.status(), StatusCode::NO_CONTENT);

    let playlist = pending.await.expect("playlist task");
    assert_eq!(playlist.status(), StatusCode::NOT_FOUND);
    assert!(
        started.elapsed() < Duration::from_secs(2),
        "a stopped session should not wait out the playlist budget"
    );
}

#[tokio::test]
async fn master_playlist_is_server_error_when_ffmpeg_status_fails() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    state.ffmpeg = Arc::new(FakeFfmpeg::unknown_status());
    seed_hevc(&state).await;

    let app = app(state);
    let created = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_SESSION))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&created.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    let url = body["url"].as_str().expect("url");

    let started = Instant::now();
    let playlist = app
        .oneshot(local(
            Request::builder()
                .method("GET")
                .uri(url)
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(playlist.status(), StatusCode::INTERNAL_SERVER_ERROR);
    assert!(
        started.elapsed() < Duration::from_secs(2),
        "a status failure should not wait out the playlist budget"
    );
}

#[tokio::test]
async fn transcode_session_serves_segment() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    seed_hevc(&state).await;

    let app = app(state);
    let created = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_SESSION))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&created.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    let session_id = body["sessionId"].as_str().expect("sessionId");

    let segment = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("GET")
                .uri(format!("/transcode/{session_id}/seg0.ts"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(segment.status(), StatusCode::OK);
    let bytes = segment.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(bytes.as_ref(), b"seg");

    let escaped = app
        .oneshot(local(
            Request::builder()
                .method("GET")
                .uri(format!("/transcode/{session_id}/..%2Fsecret"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(escaped.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn delete_playback_session_stops_ffmpeg() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    let fake = Arc::new(FakeFfmpeg::new());
    state.ffmpeg = fake.clone();
    seed_hevc(&state).await;

    let app = app(state);
    let created = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_SESSION))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(created.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&created.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    let session_id = body["sessionId"].as_str().expect("sessionId");

    let stopped = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/playback/session/{session_id}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(stopped.status(), StatusCode::NO_CONTENT);
    let ids = fake.stopped_ids().expect("stopped ids");
    assert_eq!(ids.len(), 1, "fake should record one stop, got {ids:?}");
    assert_eq!(
        fake.started_modes().expect("modes"),
        vec![PlaybackMode::Transcode]
    );
    assert!(!std::env::temp_dir()
        .join(format!("plix-hls-{session_id}"))
        .exists());

    let again = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/playback/session/{session_id}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(again.status(), StatusCode::NOT_FOUND);

    let missing = app
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri("/api/playback/session/does-not-exist")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(missing.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn remux_session_records_remux_mode() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(ProbeResult {
        container: "mkv".into(),
        duration_ms: None,
        video: vec![VideoStream {
            index: 0,
            codec: "h264".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: Vec::new(),
    }));
    let fake = Arc::new(FakeFfmpeg::new());
    state.ffmpeg = fake.clone();
    seed_hevc(&state).await;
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
    assert_eq!(
        fake.started_modes().expect("modes"),
        vec![PlaybackMode::Remux]
    );
}
