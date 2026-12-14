use std::sync::Arc;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{FakeProbe, LibraryKind, ProbeResult, VideoStream};
use media_db::{insert_library, LibraryRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

mod common;
use common::local;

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

#[tokio::test]
async fn create_memories_library_scan_and_list_items() {
    let fixture = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../media-core/tests/fixtures/memories");
    let dir = tempfile::tempdir().expect("tempdir");
    std::fs::copy(fixture.join("holiday.jpg"), dir.path().join("holiday.jpg")).expect("jpg");
    std::fs::copy(fixture.join("clip.mp4"), dir.path().join("clip.mp4")).expect("mp4");

    let library_id = "lib-memories".to_string();
    let probe = Arc::new(FakeProbe::new(ProbeResult {
        container: "mp4".to_string(),
        duration_ms: Some(5_000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".to_string(),
            width: Some(1280),
            height: Some(720),
        }],
        audio: vec![],
        subtitles: vec![],
    }));
    let state = test_state_with_probe(probe).await;
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Trips".to_string(),
            kind: LibraryKind::Memories,
            path: dir.path().display().to_string(),
        },
    )
    .await
    .expect("insert");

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
    let scan: serde_json::Value = serde_json::from_slice(
        &scan_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .unwrap();
    assert_eq!(scan["filesSeen"], 2);
    assert_eq!(scan["moviesUpserted"], 0);

    let list_response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri("/api/memories")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(list_response.status(), StatusCode::OK);
    let items: serde_json::Value = serde_json::from_slice(
        &list_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .unwrap();
    let items = items.as_array().expect("array");
    assert_eq!(items.len(), 2);
    let kinds: Vec<_> = items
        .iter()
        .map(|item| item["mediaKind"].as_str().unwrap())
        .collect();
    assert!(kinds.contains(&"photo"));
    assert!(kinds.contains(&"video"));
    let video = items
        .iter()
        .find(|item| item["mediaKind"] == "video")
        .expect("video row");
    assert_eq!(video["libraryId"], library_id);
    assert_eq!(video["durationMs"], 5_000);
    assert!(video["id"].as_str().is_some());

    let movies_response = app(state)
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
    .unwrap();
    assert!(movies.as_array().expect("movies").is_empty());
}

#[tokio::test]
async fn list_memories_without_query_returns_every_item() {
    let fixture = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../media-core/tests/fixtures/memories");
    let dir = tempfile::tempdir().expect("tempdir");
    std::fs::copy(fixture.join("holiday.jpg"), dir.path().join("holiday.jpg")).expect("jpg");
    std::fs::copy(fixture.join("clip.mp4"), dir.path().join("clip.mp4")).expect("mp4");
    std::fs::copy(fixture.join("holiday.jpg"), dir.path().join("second.jpg")).expect("jpg2");

    let library_id = "lib-memories-page".to_string();
    let probe = Arc::new(FakeProbe::new(ProbeResult {
        container: "mp4".to_string(),
        duration_ms: Some(5_000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".to_string(),
            width: Some(1280),
            height: Some(720),
        }],
        audio: vec![],
        subtitles: vec![],
    }));
    let state = test_state_with_probe(probe).await;
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Trips".to_string(),
            kind: LibraryKind::Memories,
            path: dir.path().display().to_string(),
        },
    )
    .await
    .expect("insert");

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

    let list_response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri("/api/memories")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(list_response.status(), StatusCode::OK);
    let items: serde_json::Value = serde_json::from_slice(
        &list_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .unwrap();
    assert_eq!(items.as_array().expect("array").len(), 3);

    let page_response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/memories?limit=1&offset=1")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(page_response.status(), StatusCode::OK);
    let page: serde_json::Value = serde_json::from_slice(
        &page_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .unwrap();
    assert_eq!(page.as_array().expect("page").len(), 1);
}

#[tokio::test]
async fn post_libraries_accepts_memories_kind() {
    let state = test_state_with_probe(Arc::new(FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    })))
    .await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/libraries")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"name":"Photos","kind":"memories","path":"/photos"}"#,
                ))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let created: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(created["kind"], "memories");
}
