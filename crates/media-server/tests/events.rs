use std::time::Duration;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{DeviceEvent, DeviceKind};
use media_db::{insert_device, DeviceRecord};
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

#[tokio::test]
async fn unknown_device_events_are_not_found() {
    let state = test_state().await;
    let response = app(state)
        .oneshot(
            Request::builder()
                .uri("/api/devices/missing/events")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn connected_tv_receives_play_as_sse() {
    let state = test_state().await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;
    let hub = state.hub.clone();
    let app = app(state);

    let response = tokio::time::timeout(
        Duration::from_secs(2),
        app.oneshot(
            Request::builder()
                .uri("/api/devices/tv-1/events")
                .body(Body::empty())
                .unwrap(),
        ),
    )
    .await
    .expect("response headers")
    .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let content_type = response
        .headers()
        .get("content-type")
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");
    assert!(
        content_type.starts_with("text/event-stream"),
        "{content_type}"
    );

    hub.send(
        "tv-1",
        DeviceEvent::Play {
            session_id: "s1".to_string(),
            url: "/stream/abc".to_string(),
            start_position_ms: 0,
        },
    )
    .await
    .expect("send play");

    let mut body = response.into_body();
    let mut collected = Vec::new();
    let deadline = tokio::time::Instant::now() + Duration::from_secs(2);
    while tokio::time::Instant::now() < deadline
        && !String::from_utf8_lossy(&collected).contains("/stream/abc")
    {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        match tokio::time::timeout(remaining, body.frame()).await {
            Ok(Some(Ok(frame))) => {
                if let Ok(data) = frame.into_data() {
                    collected.extend_from_slice(&data);
                }
            }
            _ => break,
        }
    }

    let text = String::from_utf8_lossy(&collected);
    assert!(
        text.contains(r#""type":"Play""#) && text.contains("/stream/abc"),
        "sse body: {text}"
    );
}

#[tokio::test]
async fn idle_event_stream_emits_keep_alive_comment() {
    let state = test_state().await;
    seed_device(&state, "tv-idle", DeviceKind::Tv).await;
    // oneshot drops the router; keep the hub so the subscription stays open.
    let _hub = state.hub.clone();
    let app = app(state);

    let response = tokio::time::timeout(
        Duration::from_secs(2),
        app.oneshot(
            Request::builder()
                .uri("/api/devices/tv-idle/events")
                .body(Body::empty())
                .unwrap(),
        ),
    )
    .await
    .expect("response headers")
    .unwrap();

    assert_eq!(response.status(), StatusCode::OK);

    let mut body = response.into_body();
    let mut collected = Vec::new();
    let deadline = tokio::time::Instant::now() + Duration::from_secs(3);
    while tokio::time::Instant::now() < deadline && !sse_comment(&collected) {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        match tokio::time::timeout(remaining, body.frame()).await {
            Ok(Some(Ok(frame))) => {
                if let Ok(data) = frame.into_data() {
                    collected.extend_from_slice(&data);
                }
            }
            _ => break,
        }
    }

    let text = String::from_utf8_lossy(&collected);
    assert!(
        sse_comment(&collected),
        "expected an SSE keep-alive comment, body: {text}"
    );
}

fn sse_comment(bytes: &[u8]) -> bool {
    String::from_utf8_lossy(bytes)
        .lines()
        .any(|line| line.starts_with(':'))
}
