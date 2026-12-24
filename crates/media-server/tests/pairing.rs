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
use std::sync::Arc;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use media_core::PairingPin;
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

#[tokio::test]
async fn pairing_complete_rejects_wrong_pin() {
    let state = test_state().await;
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let app = app(state);

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"000000","deviceName":"Pixel","deviceKind":"phone"}"#,
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    let _ = response.into_body().collect().await;
}

fn pairing_complete_request(pin: &str) -> Request<Body> {
    let req = Request::builder()
        .method("POST")
        .uri("/api/pairing/complete")
        .header("content-type", "application/json")
        .body(Body::from(format!(
            r#"{{"pin":"{pin}","deviceName":"Pixel","deviceKind":"phone"}}"#
        )))
        .unwrap();
    common::lan_peer(req)
}

#[tokio::test]
async fn pairing_complete_locks_out_after_five_wrong_pins() {
    let state = test_state().await;
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let app = app(state.clone());

    for attempt in 1..=5 {
        let response = app
            .clone()
            .oneshot(pairing_complete_request("000000"))
            .await
            .unwrap();
        assert_eq!(
            response.status(),
            StatusCode::UNAUTHORIZED,
            "wrong attempt {attempt} should stay 401"
        );
        let _ = response.into_body().collect().await;
        if attempt < 5 {
            assert!(
                state.pairing_pin.lock().unwrap().is_some(),
                "PIN should remain until lockout"
            );
        }
    }

    assert!(
        state.pairing_pin.lock().unwrap().is_none(),
        "PIN cleared after five failed attempts"
    );

    let sixth = app
        .clone()
        .oneshot(pairing_complete_request("000000"))
        .await
        .unwrap();
    assert_eq!(
        sixth.status(),
        StatusCode::UNAUTHORIZED,
        "sixth wrong attempt must be 401 (PIN already cleared)"
    );
    let _ = sixth.into_body().collect().await;

    let correct = app
        .clone()
        .oneshot(pairing_complete_request("123456"))
        .await
        .unwrap();
    assert_eq!(
        correct.status(),
        StatusCode::UNAUTHORIZED,
        "correct PIN must fail after lockout"
    );
}

#[tokio::test]
async fn new_pairing_after_lockout_resets_failure_count() {
    let state = test_state().await;
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let app = app(state.clone());
    for _ in 0..5 {
        let r = app
            .clone()
            .oneshot(pairing_complete_request("000000"))
            .await
            .unwrap();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
        let _ = r.into_body().collect().await;
    }
    assert!(state.pairing_pin.lock().unwrap().is_none());

    let start = app
        .clone()
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/start")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(start.status(), StatusCode::OK);
    let started: serde_json::Value =
        serde_json::from_slice(&start.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let pin = started["pin"].as_str().expect("pin").to_string();

    let wrong_pin = if pin == "000000" { "111111" } else { "000000" };
    let wrong = app
        .clone()
        .oneshot(pairing_complete_request(wrong_pin))
        .await
        .unwrap();
    assert_eq!(wrong.status(), StatusCode::UNAUTHORIZED);
    let _ = wrong.into_body().collect().await;

    let ok = app
        .clone()
        .oneshot(pairing_complete_request(&pin))
        .await
        .unwrap();
    assert_eq!(ok.status(), StatusCode::OK);
}

#[tokio::test]
async fn pairing_complete_returns_token_once() {
    let state = test_state().await;
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let app = app(state);

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"123456","deviceName":"Pixel","deviceKind":"phone"}"#,
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    let token = body["token"].as_str().expect("token string");
    assert!(
        token.len() >= 32,
        "token should be 32+ chars, got {}",
        token.len()
    );
    assert!(body["deviceId"].as_str().is_some_and(|id| !id.is_empty()));
}

#[tokio::test]
async fn movies_without_bearer_on_lan_returns_401() {
    let state = test_state_lan().await;
    let app = app(state);

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/movies")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn movies_with_bearer_on_lan_returns_200() {
    let state = test_state_lan().await;
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "654321".into(),
        expires_at_unix: u64::MAX,
    });
    let mut app = app(state).into_service();

    let pair = Request::builder()
        .method("POST")
        .uri("/api/pairing/complete")
        .header("content-type", "application/json")
        .body(Body::from(
            r#"{"pin":"654321","deviceName":"Pixel","deviceKind":"phone"}"#,
        ))
        .unwrap();
    let pair_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(pair)
        .await
        .unwrap();
    assert_eq!(pair_response.status(), StatusCode::OK);
    let paired: serde_json::Value = serde_json::from_slice(
        &pair_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("pair json");
    let token = paired["token"].as_str().expect("token").to_string();

    let movies = Request::builder()
        .uri("/api/movies")
        .header("authorization", format!("Bearer {token}"))
        .body(Body::empty())
        .unwrap();
    let movies_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(movies)
        .await
        .unwrap();
    assert_eq!(movies_response.status(), StatusCode::OK);
}

#[tokio::test]
async fn pairing_complete_includes_cert_pin_when_lan_enabled() {
    let mut state = test_state_lan().await;
    state.lan_cert_sha256 = Some(Arc::from("abcd1234"));
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "111111".into(),
        expires_at_unix: u64::MAX,
    });
    let app = app(state);

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"111111","deviceName":"Pixel","deviceKind":"phone"}"#,
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["certSha256"], "abcd1234");
}

#[tokio::test]
async fn health_without_bearer_on_lan_returns_200() {
    let state = test_state_lan().await;
    let app = app(state);

    let response = app
        .oneshot(
            Request::builder()
                .uri("/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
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

async fn device_last_seen_ms(pool: &SqlitePool, id: &str) -> Option<i64> {
    sqlx::query_scalar("SELECT last_seen_at FROM devices WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await
        .expect("query last_seen_at")
        .flatten()
}

struct PairedPhone {
    device_id: String,
    token: String,
}

async fn pair_phone_on_lan<S>(service: &mut S) -> PairedPhone
where
    S: Service<Request<Body>, Response = Response, Error = Infallible> + Send,
    S::Future: Send,
{
    let response = ServiceExt::<Request<Body>>::ready(service)
        .await
        .expect("pairing service ready")
        .call(lan_peer(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"123456","deviceName":"Pixel","deviceKind":"phone"}"#,
                ))
                .unwrap(),
        ))
        .await
        .expect("pairing response");
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    PairedPhone {
        device_id: body["deviceId"].as_str().expect("device id").to_string(),
        token: body["token"].as_str().expect("token").to_string(),
    }
}

/// Acceptance: once the throttle window has passed, the next bearer request writes again.
#[tokio::test]
async fn bearer_rewrites_last_seen_after_throttle_window() {
    let state = test_state_lan().await;
    let pool = state.pool.clone();
    let throttle = state.device_last_seen_throttle.clone();
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let mut service = app(state).into_service();

    let PairedPhone { device_id, token } = pair_phone_on_lan(&mut service).await;

    let first = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(bearer_get("/api/movies", &token))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    let _ = first.into_body().collect().await;
    let after_first = device_last_seen_ms(&pool, &device_id)
        .await
        .expect("first bearer request should set last_seen_at");

    let stale_ms = after_first - 61_000;
    sqlx::query("UPDATE devices SET last_seen_at = ? WHERE id = ?")
        .bind(stale_ms)
        .bind(&device_id)
        .execute(&pool)
        .await
        .expect("seed stale last_seen_at");
    throttle
        .lock()
        .expect("throttle lock")
        .insert(device_id.clone(), u64::try_from(stale_ms / 1000).unwrap());

    let second = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(bearer_get("/api/movies", &token))
        .await
        .unwrap();
    assert_eq!(second.status(), StatusCode::OK);
    let _ = second.into_body().collect().await;

    let after_second = device_last_seen_ms(&pool, &device_id)
        .await
        .expect("rewrite after throttle window");
    assert!(
        after_second > stale_ms,
        "request after the window must rewrite last_seen_at (got {after_second}, stale {stale_ms})"
    );
}

/// Acceptance: `GET /api/devices` returns `lastSeenAt` after authenticated requests.
#[tokio::test]
async fn list_devices_includes_last_seen_after_bearer_request() {
    let state = test_state_lan().await;
    let pool = state.pool.clone();
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let mut service = app(state.clone()).into_service();

    let PairedPhone { device_id, token } = pair_phone_on_lan(&mut service).await;

    let touch = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(bearer_get("/api/movies", &token))
        .await
        .unwrap();
    assert_eq!(touch.status(), StatusCode::OK);
    let _ = touch.into_body().collect().await;

    let list = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(bearer_get("/api/devices", &token))
        .await
        .unwrap();
    assert_eq!(list.status(), StatusCode::OK);
    let devices: serde_json::Value =
        serde_json::from_slice(&list.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let entry = devices
        .as_array()
        .expect("device array")
        .iter()
        .find(|row| row["id"].as_str() == Some(device_id.as_str()))
        .expect("paired device in list");
    assert!(
        entry
            .get("lastSeenAt")
            .and_then(serde_json::Value::as_i64)
            .is_some(),
        "lastSeenAt should be set after bearer traffic: {entry}"
    );
    assert_eq!(
        entry["lastSeenAt"].as_i64(),
        device_last_seen_ms(&pool, &device_id).await,
        "API lastSeenAt should match database"
    );
}

/// Acceptance: at most one DB write per device per throttle window.
#[tokio::test]
async fn bearer_throttles_last_seen_writes_within_sixty_seconds() {
    let state = test_state_lan().await;
    let pool = state.pool.clone();
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let mut service = app(state).into_service();

    let PairedPhone { device_id, token } = pair_phone_on_lan(&mut service).await;

    let first = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(bearer_get("/api/movies", &token))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    let _ = first.into_body().collect().await;

    let after_first = device_last_seen_ms(&pool, &device_id)
        .await
        .expect("first bearer request should set last_seen_at");

    let second = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(bearer_get("/api/movies", &token))
        .await
        .unwrap();
    assert_eq!(second.status(), StatusCode::OK);
    let _ = second.into_body().collect().await;

    let after_second = device_last_seen_ms(&pool, &device_id).await;
    assert_eq!(
        after_second,
        Some(after_first),
        "second request inside throttle window must not rewrite last_seen_at"
    );
}

/// Acceptance: trusted-local loopback requests do not update any device row.
#[tokio::test]
async fn trusted_local_requests_do_not_touch_last_seen() {
    let state = test_state_lan().await;
    let pool = state.pool.clone();
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let mut service = app(state.clone()).into_service();

    let PairedPhone { device_id, token } = pair_phone_on_lan(&mut service).await;

    assert!(
        device_last_seen_ms(&pool, &device_id).await.is_none(),
        "newly paired device should have no last_seen_at yet"
    );

    let local_list = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(local(
            Request::builder()
                .uri("/api/devices")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(local_list.status(), StatusCode::OK);
    let _ = local_list.into_body().collect().await;

    assert!(
        device_last_seen_ms(&pool, &device_id).await.is_none(),
        "trusted-local list must not set last_seen_at"
    );

    let bearer = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(bearer_get("/api/movies", &token))
        .await
        .unwrap();
    assert_eq!(bearer.status(), StatusCode::OK);
    let _ = bearer.into_body().collect().await;
    let seen = device_last_seen_ms(&pool, &device_id)
        .await
        .expect("bearer should set last_seen");

    let local_movies = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(local(
            Request::builder()
                .uri("/api/movies")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(local_movies.status(), StatusCode::OK);
    let _ = local_movies.into_body().collect().await;

    assert_eq!(
        device_last_seen_ms(&pool, &device_id).await,
        Some(seen),
        "trusted-local protected route must not change last_seen_at"
    );
}

#[tokio::test]
async fn pairing_start_with_bearer_on_lan_returns_pin() {
    let state = test_state_lan().await;
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "111111".into(),
        expires_at_unix: u64::MAX,
    });
    let mut app = app(state).into_service();

    let pair = Request::builder()
        .method("POST")
        .uri("/api/pairing/complete")
        .header("content-type", "application/json")
        .body(Body::from(
            r#"{"pin":"111111","deviceName":"Pixel","deviceKind":"phone"}"#,
        ))
        .unwrap();
    let pair_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(pair)
        .await
        .unwrap();
    assert_eq!(pair_response.status(), StatusCode::OK);
    let paired: serde_json::Value = serde_json::from_slice(
        &pair_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("pair json");
    let token = paired["token"].as_str().expect("token");

    let start = Request::builder()
        .method("POST")
        .uri("/api/pairing/start")
        .header("authorization", format!("Bearer {token}"))
        .body(Body::empty())
        .unwrap();
    let start_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(lan_peer(start))
        .await
        .unwrap();
    assert_eq!(start_response.status(), StatusCode::OK);
    let started: serde_json::Value = serde_json::from_slice(
        &start_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("start json");
    assert!(started["pin"]
        .as_str()
        .is_some_and(|pin| pin.len() == 6 && pin.chars().all(|ch| ch.is_ascii_digit())));
}

#[tokio::test]
async fn pairing_start_on_lan_with_invalid_bearer_returns_unauthorized() {
    let app = app(test_state_lan().await);
    let response = app
        .oneshot(lan_peer(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/start")
                .header("authorization", "Bearer not-a-real-token")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn pairing_start_on_lan_without_bearer_stays_forbidden() {
    let app = app(test_state_lan().await);
    let response = app
        .oneshot(lan_peer(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/start")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}
