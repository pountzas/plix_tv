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
use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use http_body_util::BodyExt;
use media_core::PairingPin;
use media_server::auth::trusted_desktop_origins;
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;

mod common;
use common::{lan_peer, local};
use tower::ServiceExt;

async fn test_state(lan_enabled: bool) -> AppState {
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
    state.lan_enabled = lan_enabled;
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

fn movies_get_with_origin(origin: &str) -> Request<Body> {
    local(
        Request::builder()
            .method(Method::GET)
            .uri("/api/movies")
            .header(header::ORIGIN, origin)
            .body(Body::empty())
            .unwrap(),
    )
}

fn options_preflight(origin: &str) -> Request<Body> {
    local(
        Request::builder()
            .method(Method::OPTIONS)
            .uri("/api/movies")
            .header(header::ORIGIN, origin)
            .header(header::ACCESS_CONTROL_REQUEST_METHOD, "GET")
            .body(Body::empty())
            .unwrap(),
    )
}

async fn access_control_allow_origin(
    app: &mut axum::routing::RouterIntoService<Body>,
    request: Request<Body>,
) -> Option<String> {
    let response = ServiceExt::<Request<Body>>::ready(app)
        .await
        .unwrap()
        .call(request)
        .await
        .unwrap();
    response
        .headers()
        .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
        .map(|value| value.to_str().expect("utf8").to_string())
}

#[tokio::test]
async fn movies_with_origin_and_bearer_returns_cors_headers_when_lan_on() {
    let state = test_state(true).await;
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

#[tokio::test]
async fn lan_off_desktop_origins_return_acao_on_movies() {
    let state = test_state(false).await;
    let mut app = app(state).into_service();

    for origin in trusted_desktop_origins() {
        let allow = access_control_allow_origin(&mut app, movies_get_with_origin(origin))
            .await
            .unwrap_or_else(|| panic!("missing ACAO for {origin}"));
        assert_eq!(allow, origin, "expected echo for {origin}");
    }
}

#[tokio::test]
async fn lan_off_foreign_origin_omits_acao_on_movies() {
    let state = test_state(false).await;
    let mut app = app(state).into_service();

    let allow =
        access_control_allow_origin(&mut app, movies_get_with_origin("http://evil.example")).await;
    assert!(allow.is_none(), "foreign origin must not receive ACAO");
}

#[tokio::test]
async fn lan_off_desktop_origin_options_preflight_returns_acao() {
    let state = test_state(false).await;
    let mut app = app(state).into_service();

    for origin in trusted_desktop_origins() {
        let allow = access_control_allow_origin(&mut app, options_preflight(origin))
            .await
            .unwrap_or_else(|| panic!("missing ACAO on OPTIONS for {origin}"));
        assert_eq!(allow, origin);
    }
}

fn options_preflight_with_request_header(origin: &str, request_header: &str) -> Request<Body> {
    lan_peer(
        Request::builder()
            .method(Method::OPTIONS)
            .uri("/api/movies")
            .header(header::ORIGIN, origin)
            .header(header::ACCESS_CONTROL_REQUEST_METHOD, "GET")
            .header(header::ACCESS_CONTROL_REQUEST_HEADERS, request_header)
            .body(Body::empty())
            .unwrap(),
    )
}

#[tokio::test]
async fn lan_on_preflight_allows_range_request_header() {
    let state = test_state(true).await;
    let mut app = app(state).into_service();

    let response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(options_preflight_with_request_header(
            "http://tv.example",
            "range",
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let allow_headers = response
        .headers()
        .get(header::ACCESS_CONTROL_ALLOW_HEADERS)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");
    assert!(
        allow_headers.to_ascii_lowercase().contains("range"),
        "ACAH should allow Range, got: {allow_headers}"
    );
}

#[tokio::test]
async fn lan_on_preflight_allows_accept_request_header() {
    let state = test_state(true).await;
    let mut app = app(state).into_service();

    let response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(options_preflight_with_request_header(
            "http://tv.example",
            "accept",
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let allow_headers = response
        .headers()
        .get(header::ACCESS_CONTROL_ALLOW_HEADERS)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");
    assert!(
        allow_headers.to_ascii_lowercase().contains("accept"),
        "ACAH should allow Accept, got: {allow_headers}"
    );
}

#[tokio::test]
async fn lan_on_foreign_origin_with_bearer_still_gets_cors() {
    let state = test_state(true).await;
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "111111".into(),
        expires_at_unix: u64::MAX,
    });
    let mut app = app(state).into_service();
    let token = pair_and_get_token(&mut app).await;

    let movies = lan_peer(
        Request::builder()
            .uri("/api/movies")
            .header(header::ORIGIN, "http://evil.example")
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
    assert!(
        response
            .headers()
            .contains_key(header::ACCESS_CONTROL_ALLOW_ORIGIN),
        "LAN mode CORS should apply for paired LAN clients"
    );
}
