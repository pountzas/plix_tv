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

use axum::body::Body;
use axum::http::{Request, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use media_core::{DeviceKind, PairingPin};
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

fn authed(method: &str, uri: &str, token: &str, body: Option<&str>) -> Request<Body> {
    let mut builder = Request::builder()
        .method(method)
        .uri(uri)
        .header("authorization", format!("Bearer {token}"));
    if body.is_some() {
        builder = builder.header("content-type", "application/json");
    }
    lan_peer(
        builder
            .body(Body::from(body.unwrap_or("").to_string()))
            .unwrap(),
    )
}

const TV_PROFILE: &str =
    r#"{"video":["h264","hevc"],"audio":["aac","ac3","eac3"],"containers":["mp4","mkv"]}"#;

#[tokio::test]
async fn phone_lists_the_profile_a_tv_reported() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room", "tv").await;
    let phone = pair_device(&mut service, &state, "Pixel", "phone").await;

    let put = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("put ready")
        .call(authed(
            "PUT",
            &format!("/api/devices/{}/capabilities", tv.id),
            &tv.token,
            Some(TV_PROFILE),
        ))
        .await
        .expect("put response");
    assert_eq!(put.status(), StatusCode::NO_CONTENT);

    let listed = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("list ready")
        .call(authed("GET", "/api/devices", &phone.token, None))
        .await
        .expect("list response");
    assert_eq!(listed.status(), StatusCode::OK);
    let devices: Vec<serde_json::Value> =
        serde_json::from_slice(&listed.into_body().collect().await.unwrap().to_bytes())
            .expect("devices json");
    let tv_row = devices
        .iter()
        .find(|device| device["id"] == tv.id)
        .expect("tv in list");
    assert_eq!(
        tv_row["capabilities"],
        serde_json::json!({
            "video": ["h264", "hevc"],
            "audio": ["aac", "ac3", "eac3"],
            "containers": ["mp4", "mkv"]
        })
    );
    let phone_row = devices
        .iter()
        .find(|device| device["id"] == phone.id)
        .expect("phone in list");
    assert!(phone_row["capabilities"].is_null());
}

#[tokio::test]
async fn another_device_cannot_overwrite_tv_capabilities() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room", "tv").await;
    let phone = pair_device(&mut service, &state, "Pixel", "phone").await;

    let put = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("put ready")
        .call(authed(
            "PUT",
            &format!("/api/devices/{}/capabilities", tv.id),
            &phone.token,
            Some(TV_PROFILE),
        ))
        .await
        .expect("put response");
    assert_eq!(put.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn known_device_stores_a_report_and_an_unknown_device_is_not_found() {
    let state = test_state().await;
    insert_device(
        &state.pool,
        &DeviceRecord {
            id: "tv-1".into(),
            name: "Living room".into(),
            kind: DeviceKind::Tv,
            token_hash: "hash-tv-1".into(),
            capabilities_json: None,
            last_seen_at: None,
            is_admin: false,
            max_pegi: None,
        },
    )
    .await
    .expect("seed tv");
    let mut service = app(state).into_service();

    let stored = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("put ready")
        .call(local(
            Request::builder()
                .method("PUT")
                .uri("/api/devices/tv-1/capabilities")
                .header("content-type", "application/json")
                .body(Body::from(TV_PROFILE))
                .unwrap(),
        ))
        .await
        .expect("put response");
    assert_eq!(stored.status(), StatusCode::NO_CONTENT);

    let missing = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("missing ready")
        .call(local(
            Request::builder()
                .method("PUT")
                .uri("/api/devices/missing/capabilities")
                .header("content-type", "application/json")
                .body(Body::from(TV_PROFILE))
                .unwrap(),
        ))
        .await
        .expect("missing response");
    assert_eq!(missing.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn incomplete_capability_report_is_rejected_and_not_stored() {
    let state = test_state().await;
    insert_device(
        &state.pool,
        &DeviceRecord {
            id: "tv-1".into(),
            name: "Living room".into(),
            kind: DeviceKind::Tv,
            token_hash: "hash-tv-1".into(),
            capabilities_json: None,
            last_seen_at: None,
            is_admin: false,
            max_pegi: None,
        },
    )
    .await
    .expect("seed tv");
    let mut service = app(state).into_service();

    for body in [r"{}", r#"{"video":["h264"]}"#] {
        let rejected = ServiceExt::<Request<Body>>::ready(&mut service)
            .await
            .expect("put ready")
            .call(local(
                Request::builder()
                    .method("PUT")
                    .uri("/api/devices/tv-1/capabilities")
                    .header("content-type", "application/json")
                    .body(Body::from(body))
                    .unwrap(),
            ))
            .await
            .expect("put response");
        assert_eq!(rejected.status(), StatusCode::UNPROCESSABLE_ENTITY);
    }

    let listed = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("list ready")
        .call(local(
            Request::builder()
                .uri("/api/devices")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .expect("list response");
    assert_eq!(listed.status(), StatusCode::OK);
    let devices: Vec<serde_json::Value> =
        serde_json::from_slice(&listed.into_body().collect().await.unwrap().to_bytes())
            .expect("devices json");
    let tv = devices
        .iter()
        .find(|device| device["id"] == "tv-1")
        .expect("tv in list");
    assert!(tv["capabilities"].is_null());
}

#[tokio::test]
async fn malformed_capability_report_is_rejected() {
    let state = test_state().await;
    let response = app(state)
        .oneshot(local(
            Request::builder()
                .method("PUT")
                .uri("/api/devices/missing/capabilities")
                .header("content-type", "application/json")
                .body(Body::from(r#"{"video":"h264"}"#))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNPROCESSABLE_ENTITY);
}
