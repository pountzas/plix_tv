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
use std::convert::Infallible;
use std::net::SocketAddr;
use std::time::Duration;

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use media_core::{DeviceEvent, DeviceKind, PairingPin};
use media_db::{insert_device, DeviceRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;

mod common;
use common::{lan_peer, local};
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

async fn test_state_lan() -> AppState {
    let mut state = test_state().await;
    state.lan_enabled = true;
    state
}

struct PairedDevice {
    id: String,
    token: String,
}

async fn pair_device<S>(service: &mut S, state: &AppState, name: &str, kind: &str) -> PairedDevice
where
    S: Service<Request<Body>, Response = Response, Error = Infallible> + Send,
    S::Future: Send,
{
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let response = ServiceExt::<Request<Body>>::ready(&mut *service)
        .await
        .expect("pairing service ready")
        .call(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(format!(
                    r#"{{"pin":"123456","deviceName":"{name}","deviceKind":"{kind}"}}"#
                )))
                .unwrap(),
        )
        .await
        .expect("pairing response");
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("pair json");
    PairedDevice {
        id: body["deviceId"].as_str().expect("device id").to_string(),
        token: body["token"].as_str().expect("token").to_string(),
    }
}

fn bearer_get(uri: &str, token: &str) -> Request<Body> {
    lan_peer(
        Request::builder()
            .uri(uri)
            .header("authorization", format!("Bearer {token}"))
            .body(Body::empty())
            .unwrap(),
    )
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

#[tokio::test]
async fn unknown_device_events_are_not_found() {
    let state = test_state().await;
    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/devices/missing/events")
                .body(Body::empty())
                .unwrap(),
        ))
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
        app.oneshot(local(
            Request::builder()
                .uri("/api/devices/tv-1/events")
                .body(Body::empty())
                .unwrap(),
        )),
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
        app.oneshot(local(
            Request::builder()
                .uri("/api/devices/tv-idle/events")
                .body(Body::empty())
                .unwrap(),
        )),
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

#[tokio::test]
async fn phone_token_cannot_subscribe_to_the_tv_event_stream() {
    let state = test_state_lan().await;
    let hub = state.hub.clone();
    let mut service = app(state.clone()).into_service();
    let phone = pair_device(&mut service, &state, "Pixel", "phone").await;
    let tv = pair_device(&mut service, &state, "Living room", "tv").await;

    let tv_response = tokio::time::timeout(
        Duration::from_secs(2),
        ServiceExt::<Request<Body>>::ready(&mut service)
            .await
            .expect("tv events ready")
            .call(bearer_get(
                &format!("/api/devices/{}/events", tv.id),
                &tv.token,
            )),
    )
    .await
    .expect("tv response headers")
    .expect("tv events response");
    assert_eq!(tv_response.status(), StatusCode::OK);

    let phone_response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("phone events ready")
        .call(bearer_get(
            &format!("/api/devices/{}/events", tv.id),
            &phone.token,
        ))
        .await
        .expect("phone events response");
    assert_eq!(phone_response.status(), StatusCode::FORBIDDEN);
    drop(phone_response);

    hub.send(
        &tv.id,
        DeviceEvent::Play {
            session_id: "s1".to_string(),
            url: "/stream/abc".to_string(),
            start_position_ms: 0,
        },
    )
    .await
    .expect("tv still owns the stream");

    let text = collect_sse_until(tv_response, "/stream/abc").await;
    assert!(
        text.contains(r#""type":"Play""#) && text.contains("/stream/abc"),
        "tv should still receive the cast, sse body: {text}"
    );
}

#[tokio::test]
async fn tv_token_on_its_own_event_stream_is_sse() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room", "tv").await;

    let response = tokio::time::timeout(
        Duration::from_secs(2),
        ServiceExt::<Request<Body>>::ready(&mut service)
            .await
            .expect("events ready")
            .call(bearer_get(
                &format!("/api/devices/{}/events", tv.id),
                &tv.token,
            )),
    )
    .await
    .expect("response headers")
    .expect("events response");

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
}

#[tokio::test]
async fn phone_token_on_its_own_event_stream_is_sse() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let phone = pair_device(&mut service, &state, "Pixel", "phone").await;

    let response = tokio::time::timeout(
        Duration::from_secs(2),
        ServiceExt::<Request<Body>>::ready(&mut service)
            .await
            .expect("events ready")
            .call(bearer_get(
                &format!("/api/devices/{}/events", phone.id),
                &phone.token,
            )),
    )
    .await
    .expect("response headers")
    .expect("events response");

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
}

#[tokio::test]
async fn tv_token_on_another_device_event_stream_is_forbidden() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let phone = pair_device(&mut service, &state, "Pixel", "phone").await;
    let tv = pair_device(&mut service, &state, "Living room", "tv").await;

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("events ready")
        .call(bearer_get(
            &format!("/api/devices/{}/events", phone.id),
            &tv.token,
        ))
        .await
        .expect("events response");

    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn token_on_unknown_device_event_stream_is_forbidden() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room", "tv").await;

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("events ready")
        .call(bearer_get(
            "/api/devices/not-a-real-device/events",
            &tv.token,
        ))
        .await
        .expect("events response");

    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn phone_token_can_still_list_devices() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let phone = pair_device(&mut service, &state, "Pixel", "phone").await;
    let tv = pair_device(&mut service, &state, "Living room", "tv").await;

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("devices ready")
        .call(bearer_get("/api/devices", &phone.token))
        .await
        .expect("devices response");

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let text = String::from_utf8_lossy(&body);
    assert!(
        text.contains(&tv.id),
        "phone should still see paired devices, body: {text}"
    );
}

#[tokio::test]
async fn trusted_loopback_without_bearer_can_open_a_device_event_stream() {
    let state = test_state_lan().await;
    seed_device(&state, "tv-1", DeviceKind::Tv).await;

    let response = tokio::time::timeout(
        Duration::from_secs(2),
        app(state).oneshot(
            Request::builder()
                .uri("/api/devices/tv-1/events")
                .header("host", "127.0.0.1:32400")
                .extension(ConnectInfo(SocketAddr::from(([127, 0, 0, 1], 50000))))
                .body(Body::empty())
                .unwrap(),
        ),
    )
    .await
    .expect("response headers")
    .expect("events response");

    assert_eq!(response.status(), StatusCode::OK);
}

async fn collect_sse_until(response: Response, needle: &str) -> String {
    let mut body = response.into_body();
    let mut collected = Vec::new();
    let deadline = tokio::time::Instant::now() + Duration::from_secs(2);
    while tokio::time::Instant::now() < deadline
        && !String::from_utf8_lossy(&collected).contains(needle)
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
    String::from_utf8_lossy(&collected).into_owned()
}

fn sse_comment(bytes: &[u8]) -> bool {
    String::from_utf8_lossy(bytes)
        .lines()
        .any(|line| line.starts_with(':'))
}
