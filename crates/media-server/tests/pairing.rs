use std::sync::Arc;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::PairingPin;
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;

mod common;
use common::local;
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

    let wrong_pin = if pin == "000000" {
        "111111"
    } else {
        "000000"
    };
    let wrong = app
        .clone()
        .oneshot(pairing_complete_request(wrong_pin))
        .await
        .unwrap();
    assert_eq!(wrong.status(), StatusCode::UNAUTHORIZED);
    let _ = wrong.into_body().collect().await;

    let ok = app.clone().oneshot(pairing_complete_request(&pin)).await.unwrap();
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
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .unwrap();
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