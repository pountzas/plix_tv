use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{parse_music_file_name, DeviceEvent, DeviceKind, LibraryKind};
use media_db::{
    insert_device, insert_library, upsert_parsed_track, DeviceRecord, LibraryRecord,
};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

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
            path: r"C:\Media\Movies".to_string(),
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
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(r#"{"mediaId":"abc","mediaKind":"movie"}"#))
                .unwrap(),
        )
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
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(format!(
                    r#"{{"mediaId":{id},"mediaKind":"movie"}}"#,
                    id = serde_json::to_string(&track_id).unwrap()
                )))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("session json");
    assert_eq!(body["mode"], "direct_play");
    let url = body["url"].as_str().expect("url");

    let streamed = app(state)
        .oneshot(
            Request::builder()
                .uri(url)
                .header("range", "bytes=0-4")
                .body(Body::empty())
                .unwrap(),
        )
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
            path: r"C:\Media\Movies".to_string(),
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
        },
    )
    .await
    .expect("insert device");
}

async fn post_session(state: AppState, body: &str) -> (StatusCode, serde_json::Value) {
    let app = app(state);
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        )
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
async fn session_targets_tv_direct_play() {
    let state = test_state().await;
    seed_file(&state, "abc").await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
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
            assert!(!session_id.is_empty());
        }
        other => panic!("expected Play, got {other:?}"),
    }
}

async fn post_command(
    app: axum::Router,
    session_id: &str,
    body: &str,
) -> StatusCode {
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/api/playback/{session_id}/command"))
                .header("content-type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        )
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
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"abc","mediaKind":"movie"}"#,
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .unwrap();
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
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"abc","mediaKind":"movie","targetDeviceId":"tv-1"}"#,
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .unwrap();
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
    assert_eq!(rx.recv().await, Some(DeviceEvent::Stop));
}
