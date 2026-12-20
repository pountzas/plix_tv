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
use std::time::{Duration, Instant};

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{
    parse_music_file_name, AudioStream, DeviceEvent, DeviceKind, FakeProbe, HwAccel, LibraryKind,
    PlaybackMode, ProbeResult, VideoStream,
};
use media_db::{insert_device, insert_library, upsert_parsed_track, DeviceRecord, LibraryRecord};
use media_server::{
    app, AppState, FakeFfmpeg, Ffmpeg, FfmpegError, FfmpegSession, FfmpegStatus, HlsJob,
    PlaybackSession,
};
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
    AppState::new(pool)
}

fn fixture_path() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/tiny.bin")
}

#[tokio::test]
async fn playback_session_direct_play() {
    let state = test_state().await;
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
    let path_str = path.to_str().expect("utf8 path");

    sqlx::query(
        "INSERT INTO media_files (id, library_id, path, movie_id, episode_id) VALUES (?, ?, ?, NULL, NULL)",
    )
    .bind("abc")
    .bind("lib-1")
    .bind(path_str)
    .execute(&state.pool)
    .await
    .expect("insert media_files");

    let app = app(state);
    let response = app
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(r#"{"mediaId":"abc","mediaKind":"movie"}"#))
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    assert_eq!(body["mode"], "direct_play");
    assert_eq!(body["url"], "/stream/abc");
    assert!(body["reason"].is_null());
}

#[tokio::test]
async fn playback_session_direct_play_for_track() {
    let state = test_state().await;
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-music".to_string(),
            name: "Music".to_string(),
            kind: LibraryKind::Music,
            path: "/home/nikos/Music".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");
    let path = fixture_path();
    let path_str = path.to_str().expect("utf8 path");
    let parsed = parse_music_file_name("01 - Radiohead - Airbag.mp3").expect("parse");
    upsert_parsed_track(&state.pool, "lib-music", path_str, &parsed)
        .await
        .expect("upsert track");
    let track_id = format!("track:lib-music:{path_str}");

    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(format!(
                    r#"{{"mediaId":{id},"mediaKind":"movie"}}"#,
                    id = serde_json::to_string(&track_id).unwrap()
                )))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    assert_eq!(body["mode"], "direct_play");
    let url = body["url"].as_str().expect("url");

    let streamed = app(state)
        .oneshot(local(
            Request::builder()
                .uri(url)
                .header("range", "bytes=0-4")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(streamed.status(), StatusCode::PARTIAL_CONTENT);
    let bytes = streamed.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&bytes[..], b"abcde");
}

async fn seed_file(state: &AppState, media_id: &str) {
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
    sqlx::query(
        "INSERT INTO media_files (id, library_id, path, movie_id, episode_id) VALUES (?, ?, ?, NULL, NULL)",
    )
    .bind(media_id)
    .bind("lib-1")
    .bind(path.to_str().expect("utf8 path"))
    .execute(&state.pool)
    .await
    .expect("insert media_files");
}

async fn seed_device(state: &AppState, id: &str, kind: DeviceKind) {
    insert_device(
        &state.pool,
        &DeviceRecord {
            id: id.to_string(),
            name: id.to_string(),
            kind,
            token_hash: format!("hash-{id}"),
            capabilities_json: None,
            last_seen_at: None,
            is_admin: false,
            max_pegi: None,
        },
    )
    .await
    .expect("insert device");
}

async fn post_session(state: AppState, body: &str) -> (StatusCode, serde_json::Value) {
    let app = app(state);
    let response = app
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        ))
        .await
        .unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let json = if bytes.is_empty() {
        serde_json::Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null)
    };
    (status, json)
}

#[tokio::test]
async fn session_rejects_unknown_target_device() {
    let state = test_state().await;
    let (status, _) = post_session(
        state,
        r#"{"mediaId":"m1","mediaKind":"movie","targetDeviceId":"missing"}"#,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn session_rejects_phone_target() {
    let state = test_state().await;
    seed_device(&state, "phone-1", DeviceKind::Phone).await;
    let (status, _) = post_session(
        state,
        r#"{"mediaId":"m1","mediaKind":"movie","targetDeviceId":"phone-1"}"#,
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn targeted_session_when_tv_not_connected_is_503() {
    let state = test_state().await;
    seed_file(&state, "abc").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let (status, body) = post_session(
        state,
        r#"{"mediaId":"abc","mediaKind":"movie","targetDeviceId":"tv-1"}"#,
    )
    .await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert!(body["sessionId"].is_null());
}

#[tokio::test]
async fn session_targets_tv_direct_play() {
    let state = test_state().await;
    seed_file(&state, "abc").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let _events = state.hub.connect("tv-1");
    let (status, body) = post_session(
        state,
        r#"{"mediaId":"abc","mediaKind":"movie","targetDeviceId":"tv-1","clientCapabilities":{"video":["h264"],"audio":["aac"],"containers":["mp4"]}}"#,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["mode"], "direct_play");
    assert_eq!(body["url"], "/stream/abc");
}

#[tokio::test]
async fn session_delivers_play_to_connected_tv() {
    let state = test_state().await;
    seed_file(&state, "abc").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let (status, body) = post_session(
        state,
        r#"{"mediaId":"abc","mediaKind":"movie","targetDeviceId":"tv-1"}"#,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["url"], "/stream/abc");
    let event = rx.recv().await.expect("play");
    match event {
        DeviceEvent::Play {
            url,
            start_position_ms,
            session_id,
        } => {
            assert_eq!(url, "/stream/abc");
            assert_eq!(start_position_ms, 0);
            assert_ne!(session_id.len(), 0);
        }
        other => panic!("expected Play, got {other:?}"),
    }
}

async fn post_command(app: axum::Router, session_id: &str, body: &str) -> StatusCode {
    let response = app
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/playback/{session_id}/command"))
                .header("content-type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        ))
        .await
        .unwrap();
    response.status()
}

#[tokio::test]
async fn command_unknown_session_is_404() {
    let state = test_state().await;
    let status = post_command(app(state), "missing-session", r#"{"type":"Pause"}"#).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn command_local_session_is_400() {
    let state = test_state().await;
    seed_file(&state, "abc").await;
    let router = app(state);
    let response = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(r#"{"mediaId":"abc","mediaKind":"movie"}"#))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let session_id = body["sessionId"].as_str().expect("sessionId");
    let status = post_command(router, session_id, r#"{"type":"Pause"}"#).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn command_pause_seek_resume_stop_reach_tv() {
    let state = test_state().await;
    seed_file(&state, "abc").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let router = app(state);
    let response = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"abc","mediaKind":"movie","targetDeviceId":"tv-1"}"#,
                ))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let session_id = body["sessionId"].as_str().expect("sessionId").to_string();
    let play = rx.recv().await.expect("play");
    match play {
        DeviceEvent::Play {
            session_id: play_session,
            ..
        } => assert_eq!(play_session, session_id),
        other => panic!("expected Play, got {other:?}"),
    }

    assert_eq!(
        post_command(router.clone(), &session_id, r#"{"type":"Pause"}"#).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(rx.recv().await, Some(DeviceEvent::Pause));

    assert_eq!(
        post_command(
            router.clone(),
            &session_id,
            r#"{"type":"Seek","positionMs":1500}"#,
        )
        .await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        rx.recv().await,
        Some(DeviceEvent::Seek { position_ms: 1500 })
    );

    assert_eq!(
        post_command(router.clone(), &session_id, r#"{"type":"Resume"}"#).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(rx.recv().await, Some(DeviceEvent::Resume));

    assert_eq!(
        post_command(router, &session_id, r#"{"type":"Stop"}"#).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        rx.recv().await,
        Some(DeviceEvent::Stop {
            session_id: session_id.clone(),
        })
    );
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

const HEVC_CAST: &str = r#"{"mediaId":"hevc-1","mediaKind":"movie","targetDeviceId":"tv-1","clientCapabilities":{"video":["h264"],"audio":["aac"],"containers":["mp4"],"maxWidth":1920,"hdr":[]}}"#;

#[tokio::test]
async fn delete_targeted_session_sends_stop_and_removes_hls() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    let fake = Arc::new(FakeFfmpeg::new());
    state.ffmpeg = fake.clone();
    seed_file(&state, "hevc-1").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let router = app(state);
    let response = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_CAST))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let session_id = body["sessionId"].as_str().expect("sessionId").to_string();
    assert!(matches!(rx.recv().await, Some(DeviceEvent::Play { .. })));

    let deleted = router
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
    let stop = tokio::time::timeout(Duration::from_secs(1), rx.recv())
        .await
        .expect("timed out waiting for Stop");
    assert_eq!(
        stop,
        Some(DeviceEvent::Stop {
            session_id: session_id.clone(),
        })
    );
    let ids = fake.stopped_ids().expect("stopped ids");
    assert_eq!(ids.len(), 1, "ffmpeg should be stopped, got {ids:?}");
    assert!(!std::env::temp_dir()
        .join(format!("plix-hls-{session_id}"))
        .exists());
}

#[tokio::test]
async fn idle_targeted_session_expires_and_stops_tv() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    let fake = Arc::new(FakeFfmpeg::new());
    state.ffmpeg = fake.clone();
    state.session_idle_timeout = Duration::from_millis(200);
    seed_file(&state, "hevc-1").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let router = app(state);
    let response = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_CAST))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let session_id = body["sessionId"].as_str().expect("sessionId").to_string();
    assert!(matches!(rx.recv().await, Some(DeviceEvent::Play { .. })));

    let early = tokio::time::timeout(Duration::from_millis(40), rx.recv()).await;
    assert!(early.is_err(), "Stop arrived before the idle timeout");

    let stop = tokio::time::timeout(Duration::from_secs(2), rx.recv())
        .await
        .expect("timed out waiting for idle Stop");
    assert_eq!(
        stop,
        Some(DeviceEvent::Stop {
            session_id: session_id.clone(),
        })
    );
    let ids = fake.stopped_ids().expect("stopped ids");
    assert_eq!(ids.len(), 1, "ffmpeg should be stopped, got {ids:?}");
    assert!(!std::env::temp_dir()
        .join(format!("plix-hls-{session_id}"))
        .exists());

    let again = router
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
}

#[tokio::test]
async fn hls_read_postpones_idle_expiry() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    let fake = Arc::new(FakeFfmpeg::new());
    state.ffmpeg = fake.clone();
    state.session_idle_timeout = Duration::from_millis(1500);
    seed_file(&state, "hevc-1").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let router = app(state);
    let response = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_CAST))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let session_id = body["sessionId"].as_str().expect("sessionId");
    assert!(matches!(rx.recv().await, Some(DeviceEvent::Play { .. })));

    let started = tokio::time::Instant::now();
    tokio::time::sleep_until(started + Duration::from_millis(500)).await;
    let segment = router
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

    tokio::time::sleep_until(started + Duration::from_millis(1750)).await;
    let early = tokio::time::timeout(Duration::from_millis(100), rx.recv()).await;
    assert!(
        early.is_err(),
        "session expired at the original idle deadline"
    );

    let stop = tokio::time::timeout(Duration::from_secs(2), rx.recv())
        .await
        .expect("timed out waiting for refreshed idle Stop");
    assert_eq!(
        stop,
        Some(DeviceEvent::Stop {
            session_id: session_id.to_string(),
        })
    );
    assert_eq!(fake.stopped_ids().expect("stopped ids").len(), 1);
}

#[tokio::test]
async fn playback_command_postpones_idle_expiry() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    state.ffmpeg = Arc::new(FakeFfmpeg::new());
    state.session_idle_timeout = Duration::from_millis(1500);
    seed_file(&state, "hevc-1").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let router = app(state);
    let response = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_CAST))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let session_id = body["sessionId"].as_str().expect("sessionId").to_string();
    assert!(matches!(rx.recv().await, Some(DeviceEvent::Play { .. })));

    let started = tokio::time::Instant::now();
    tokio::time::sleep_until(started + Duration::from_millis(500)).await;
    assert_eq!(
        post_command(router, &session_id, r#"{"type":"Pause"}"#).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(rx.recv().await, Some(DeviceEvent::Pause));

    tokio::time::sleep_until(started + Duration::from_millis(1750)).await;
    let early = tokio::time::timeout(Duration::from_millis(100), rx.recv()).await;
    assert!(
        early.is_err(),
        "session expired at the original idle deadline"
    );
    let stop = tokio::time::timeout(Duration::from_secs(2), rx.recv())
        .await
        .expect("timed out waiting for refreshed idle Stop");
    assert_eq!(
        stop,
        Some(DeviceEvent::Stop {
            session_id: session_id.clone(),
        })
    );
}

#[tokio::test]
async fn idle_direct_play_cast_is_kept_while_tv_connected() {
    let mut state = test_state().await;
    state.session_idle_timeout = Duration::from_millis(200);
    seed_file(&state, "abc").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let router = app(state);
    let response = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"abc","mediaKind":"movie","targetDeviceId":"tv-1"}"#,
                ))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let session_id = body["sessionId"].as_str().expect("sessionId").to_string();
    assert!(matches!(rx.recv().await, Some(DeviceEvent::Play { .. })));

    let idle = tokio::time::timeout(Duration::from_secs(1), rx.recv()).await;
    assert!(
        idle.is_err(),
        "direct-play cast expired while the TV was still connected"
    );

    let deleted = router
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
}

#[tokio::test]
async fn new_cast_supersedes_previous_session_for_same_tv() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    let fake = Arc::new(FakeFfmpeg::new());
    state.ffmpeg = fake.clone();
    seed_file(&state, "hevc-1").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let router = app(state);

    let first = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_CAST))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    let first_body: serde_json::Value =
        serde_json::from_slice(&first.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let first_id = first_body["sessionId"]
        .as_str()
        .expect("sessionId")
        .to_string();
    assert!(matches!(rx.recv().await, Some(DeviceEvent::Play { .. })));

    let second = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_CAST))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(second.status(), StatusCode::OK);
    let second_body: serde_json::Value =
        serde_json::from_slice(&second.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let second_id = second_body["sessionId"]
        .as_str()
        .expect("sessionId")
        .to_string();
    assert_ne!(first_id, second_id);
    assert!(matches!(rx.recv().await, Some(DeviceEvent::Play { .. })));
    assert!(
        matches!(
            rx.try_recv(),
            Err(tokio::sync::mpsc::error::TryRecvError::Empty)
        ),
        "replacing a cast must not send Stop"
    );

    let stopped = fake.stopped_ids().expect("stopped ids");
    assert_eq!(
        stopped.len(),
        1,
        "the previous ffmpeg job should be stopped, got {stopped:?}"
    );
    assert!(!std::env::temp_dir()
        .join(format!("plix-hls-{first_id}"))
        .exists());

    let gone = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/playback/session/{first_id}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(gone.status(), StatusCode::NOT_FOUND);

    let kept = router
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/playback/session/{second_id}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(kept.status(), StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn targeted_session_after_tv_disconnects_is_503_without_ffmpeg() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    let fake = Arc::new(FakeFfmpeg::new());
    state.ffmpeg = fake.clone();
    seed_file(&state, "hevc-1").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let rx = state.hub.connect("tv-1");
    drop(rx);

    let (status, body) = post_session(state, HEVC_CAST).await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert!(body["sessionId"].is_null());
    let modes = fake.started_modes().expect("started modes");
    assert!(
        modes.is_empty(),
        "a disconnected TV must not start ffmpeg, got {modes:?}"
    );
}

struct FailingStop {
    inner: FakeFfmpeg,
}

impl Ffmpeg for FailingStop {
    fn start_hls(
        &self,
        mode: PlaybackMode,
        input: &Path,
        out_dir: &Path,
        hw_accel: HwAccel,
    ) -> Result<FfmpegSession, FfmpegError> {
        self.inner.start_hls(mode, input, out_dir, hw_accel)
    }

    fn stop(&self, _session: FfmpegSession) -> Result<(), FfmpegError> {
        Err(FfmpegError {
            message: "stop failed".to_string(),
        })
    }

    fn status(&self, session: &FfmpegSession) -> Result<FfmpegStatus, FfmpegError> {
        self.inner.status(session)
    }
}

#[tokio::test]
async fn hls_temp_dir_is_removed_when_ffmpeg_stop_fails() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    state.ffmpeg = Arc::new(FailingStop {
        inner: FakeFfmpeg::new(),
    });
    seed_file(&state, "hevc-1").await;
    let router = app(state);
    let created = router
        .clone()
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
    assert_eq!(created.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&created.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["videoHeight"].as_u64(), Some(1080));
    let session_id = body["sessionId"].as_str().expect("sessionId");
    let dir = std::env::temp_dir().join(format!("plix-hls-{session_id}"));
    assert!(dir.exists(), "hls dir should exist before stop");

    let _deleted = router
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/playback/session/{session_id}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert!(
        !dir.exists(),
        "temp dir should be removed even when ffmpeg stop fails"
    );
}

struct BlockingStop {
    inner: FakeFfmpeg,
    entered: std::sync::Mutex<Option<std::sync::mpsc::SyncSender<()>>>,
    release: std::sync::Mutex<Option<std::sync::mpsc::Receiver<()>>>,
}

impl Ffmpeg for BlockingStop {
    fn start_hls(
        &self,
        mode: PlaybackMode,
        input: &Path,
        out_dir: &Path,
        hw_accel: HwAccel,
    ) -> Result<FfmpegSession, FfmpegError> {
        self.inner.start_hls(mode, input, out_dir, hw_accel)
    }

    fn stop(&self, session: FfmpegSession) -> Result<(), FfmpegError> {
        self.inner.stop(session)?;
        if let Some(tx) = self.entered.lock().expect("entered lock").take() {
            let _ = tx.send(());
        }
        if let Some(rx) = self.release.lock().expect("release lock").take() {
            let _ = rx.recv();
        }
        Ok(())
    }

    fn status(&self, session: &FfmpegSession) -> Result<FfmpegStatus, FfmpegError> {
        self.inner.status(session)
    }
}

struct ReleaseOnDrop(Option<std::sync::mpsc::Sender<()>>);

impl Drop for ReleaseOnDrop {
    fn drop(&mut self) {
        if let Some(tx) = self.0.take() {
            let _ = tx.send(());
        }
    }
}

#[tokio::test]
async fn new_cast_is_stored_before_previous_hls_stops() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    let (entered_tx, entered_rx) = std::sync::mpsc::sync_channel(1);
    let (release_tx, release_rx) = std::sync::mpsc::channel();
    state.ffmpeg = Arc::new(BlockingStop {
        inner: FakeFfmpeg::new(),
        entered: std::sync::Mutex::new(Some(entered_tx)),
        release: std::sync::Mutex::new(Some(release_rx)),
    });
    seed_file(&state, "hevc-1").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let sessions = state.sessions.clone();
    let router = app(state);

    let first = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_CAST))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    let first_body: serde_json::Value =
        serde_json::from_slice(&first.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let first_id = first_body["sessionId"]
        .as_str()
        .expect("sessionId")
        .to_string();
    assert!(matches!(rx.recv().await, Some(DeviceEvent::Play { .. })));

    let second = tokio::spawn({
        let router = router.clone();
        async move {
            router
                .oneshot(local(
                    Request::builder()
                        .method("POST")
                        .uri("/api/playback/session")
                        .header("content-type", "application/json")
                        .body(Body::from(HEVC_CAST))
                        .unwrap(),
                ))
                .await
                .unwrap()
                .status()
        }
    });

    tokio::task::spawn_blocking(move || entered_rx.recv_timeout(Duration::from_secs(3)))
        .await
        .expect("join entered")
        .expect("previous ffmpeg stop did not start");
    {
        let _release = ReleaseOnDrop(Some(release_tx));
        let guard = sessions.lock().expect("sessions");
        assert!(
            !guard.contains_key(&first_id),
            "the previous session should already be gone"
        );
        assert_eq!(
            guard.len(),
            1,
            "the new session must be stored before the previous ffmpeg stop returns"
        );
    }

    assert_eq!(second.await.expect("join cast"), StatusCode::OK);
}

#[tokio::test]
async fn idle_expiry_skips_stop_when_a_newer_cast_targets_the_tv() {
    let mut state = test_state().await;
    state.session_idle_timeout = Duration::from_millis(200);
    let fake = Arc::new(FakeFfmpeg::new());
    state.ffmpeg = fake.clone();
    seed_file(&state, "abc").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let sessions = state.sessions.clone();
    let jobs = state.hls_jobs.clone();
    let router = app(state);

    let current = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"abc","mediaKind":"movie","targetDeviceId":"tv-1"}"#,
                ))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(current.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&current.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let current_id = body["sessionId"].as_str().expect("sessionId").to_string();
    assert!(matches!(rx.recv().await, Some(DeviceEvent::Play { .. })));

    let idle_at = Instant::now()
        .checked_sub(Duration::from_mins(1))
        .expect("clock");
    let old_dir = std::env::temp_dir().join("plix-hls-old-cast");
    std::fs::create_dir_all(&old_dir).expect("old hls dir");
    sessions.lock().expect("sessions").insert(
        "old-cast".to_string(),
        PlaybackSession {
            target_device_id: Some("tv-1".to_string()),
            last_activity: idle_at,
        },
    );
    jobs.lock().expect("jobs").insert(
        "old-cast".to_string(),
        HlsJob {
            out_dir: old_dir.clone(),
            ffmpeg_session: FfmpegSession {
                id: "old-ffmpeg".to_string(),
            },
            media_id: "media-old-cast".to_string(),
            last_activity: idle_at,
        },
    );

    let stop = tokio::time::timeout(Duration::from_secs(1), rx.recv()).await;
    assert!(
        stop.is_err(),
        "idle expiry sent Stop while a newer cast targets the TV"
    );
    let stopped = fake.stopped_ids().expect("stopped ids");
    assert_eq!(
        stopped,
        vec!["old-ffmpeg".to_string()],
        "the idle job should still be stopped, got {stopped:?}"
    );
    assert!(!old_dir.exists());

    let kept = router
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/playback/session/{current_id}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(kept.status(), StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn expired_session_stop_names_itself_when_a_newer_cast_starts() {
    let mut state = test_state().await;
    state.probe = Arc::new(FakeProbe::new(hevc_probe()));
    let (entered_tx, entered_rx) = std::sync::mpsc::sync_channel(1);
    let (release_tx, release_rx) = std::sync::mpsc::channel();
    state.ffmpeg = Arc::new(BlockingStop {
        inner: FakeFfmpeg::new(),
        entered: std::sync::Mutex::new(Some(entered_tx)),
        release: std::sync::Mutex::new(Some(release_rx)),
    });
    state.session_idle_timeout = Duration::from_secs(2);
    seed_file(&state, "hevc-1").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let mut rx = state.hub.connect("tv-1");
    let sessions = state.sessions.clone();
    let router = app(state);

    let first = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_CAST))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    let first_body: serde_json::Value =
        serde_json::from_slice(&first.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let session_a = first_body["sessionId"]
        .as_str()
        .expect("sessionId")
        .to_string();
    match rx.recv().await {
        Some(DeviceEvent::Play { session_id, .. }) => assert_eq!(session_id, session_a),
        other => panic!("expected Play for the first cast, got {other:?}"),
    }
    {
        let mut guard = sessions.lock().expect("sessions");
        let session = guard.get_mut(&session_a).expect("session A");
        session.last_activity = Instant::now()
            .checked_sub(Duration::from_mins(1))
            .expect("clock");
    }

    tokio::task::spawn_blocking(move || entered_rx.recv_timeout(Duration::from_secs(5)))
        .await
        .expect("join entered")
        .expect("idle expiry did not stop the first ffmpeg job");

    let second = router
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(HEVC_CAST))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(second.status(), StatusCode::OK);
    let second_body: serde_json::Value =
        serde_json::from_slice(&second.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let session_b = second_body["sessionId"]
        .as_str()
        .expect("sessionId")
        .to_string();
    assert_ne!(session_a, session_b);
    {
        let guard = sessions.lock().expect("sessions");
        assert!(
            guard.contains_key(&session_b),
            "the newer cast must be recorded before the stale Stop is sent"
        );
        assert!(
            !guard.contains_key(&session_a),
            "the expired session must already be gone"
        );
    }

    match rx.recv().await {
        Some(DeviceEvent::Play { session_id, .. }) => assert_eq!(session_id, session_b),
        other => panic!("expected Play for the newer cast, got {other:?}"),
    }

    drop(ReleaseOnDrop(Some(release_tx)));
    match tokio::time::timeout(Duration::from_millis(800), rx.recv()).await {
        Ok(Some(DeviceEvent::Stop { session_id })) => {
            assert_eq!(
                session_id, session_a,
                "a stale Stop must name the expired session, never the newer cast"
            );
        }
        Ok(Some(other)) => panic!("unexpected event after the newer cast: {other:?}"),
        Ok(None) => panic!("event channel closed"),
        Err(_elapsed) => {}
    }

    let kept = router
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/playback/session/{session_b}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(kept.status(), StatusCode::NO_CONTENT);
}
