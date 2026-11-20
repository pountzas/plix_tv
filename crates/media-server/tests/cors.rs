use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use http_body_util::BodyExt;
use media_core::PairingPin;
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;

mod common;
use common::lan_peer;
use tower::ServiceExt;

async fn test_state_lan() -> AppState {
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
    state.lan_enabled = true;
    state
}

async fn pair_and_get_token(app: &mut axum::routing::RouterIntoService<Body>) -> String {
    let pair = Request::builder()
        .method("POST")
        .uri("/api/pairing/complete")
        .header("content-type", "application/json")
        .body(Body::from(
            r#"{"pin":"111111","deviceName":"Pixel","deviceKind":"phone"}"#,
        ))
        .unwrap();
    let pair_response = ServiceExt::<Request<Body>>::ready(app)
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
    paired["token"].as_str().expect("token").to_string()
}

#[tokio::test]
async fn movies_with_origin_and_bearer_returns_cors_headers_when_lan_on() {
    let state = test_state_lan().await;
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "111111".into(),
        expires_at_unix: u64::MAX,
    });
    let mut app = app(state).into_service();
    let token = pair_and_get_token(&mut app).await;

    let movies = lan_peer(
        Request::builder()
            .uri("/api/movies")
            .header(header::ORIGIN, "http://localhost")
            .header(header::AUTHORIZATION, format!("Bearer {token}"))
            .body(Body::empty())
            .unwrap(),
    );
    let response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(movies)
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let allow_origin = response
        .headers()
        .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
        .expect("Access-Control-Allow-Origin missing")
        .to_str()
        .expect("header utf8");
    assert!(
        allow_origin == "*" || allow_origin == "http://localhost",
        "unexpected ACAO: {allow_origin}"
    );
}
