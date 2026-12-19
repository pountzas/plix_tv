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
use std::net::SocketAddr;
use std::time::Duration;

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_server::auth::trusted_desktop_origins;
use media_server::{app, connect_pool, serve_with, AppState, FakeBonjour, ServerConfig};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tower::ServiceExt;

async fn lan_state() -> AppState {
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

fn with_peer(method: &str, uri: &str, peer: SocketAddr) -> Request<Body> {
    request_as(method, uri, peer, "127.0.0.1", None)
}

fn request_as(
    method: &str,
    uri: &str,
    peer: SocketAddr,
    host: &str,
    origin: Option<&str>,
) -> Request<Body> {
    let mut builder = Request::builder()
        .method(method)
        .uri(uri)
        .header("host", host);
    if let Some(origin) = origin {
        builder = builder.header("origin", origin);
    }
    let mut request = builder.body(Body::empty()).unwrap();
    request.extensions_mut().insert(ConnectInfo(peer));
    request
}

async fn pick_loopback_port() -> u16 {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind ephemeral port");
    let port = listener.local_addr().expect("local addr").port();
    drop(listener);
    port
}

async fn wait_for_tcp(addr: &str) {
    for _ in 0..50 {
        if TcpStream::connect(addr).await.is_ok() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    panic!("server never accepted connections on {addr}");
}

async fn http_status(addr: &str, request: &str) -> String {
    let mut stream = TcpStream::connect(addr).await.expect("connect");
    stream
        .write_all(request.as_bytes())
        .await
        .expect("write request");
    let mut buf = [0_u8; 64];
    let n = stream.read(&mut buf).await.expect("read status");
    String::from_utf8_lossy(&buf[..n]).to_string()
}

#[cfg_attr(target_os = "macos", ignore = "127.0.0.2 is not on lo0 by default")]
#[tokio::test]
async fn loopback_movies_without_bearer_returns_200() {
    let dir = tempfile::tempdir().expect("tempdir");
    let bonjour = FakeBonjour::default();
    let db_path = dir.path().join("media.db");
    let mut cfg = ServerConfig::test_lan("127.0.0.2", 0);
    cfg.lan_tls_dir = Some(dir.path().to_path_buf());
    cfg.db_path = Some(db_path.clone());
    let server = tokio::spawn(serve_with(
        connect_pool(&db_path).await.expect("pool"),
        cfg,
        bonjour.clone(),
    ));
    tokio::time::timeout(Duration::from_secs(5), bonjour.wait_settled())
        .await
        .expect("server should advertise before accept");
    let port = bonjour.last().expect("bound port").port;
    let addr = format!("127.0.0.1:{port}");
    wait_for_tcp(&addr).await;

    let status = http_status(
        &addr,
        "GET /api/movies HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
    )
    .await;

    server.abort();
    assert!(
        status.starts_with("HTTP/1.1 200"),
        "loopback catalog request without a token should succeed, got {status:?}"
    );
}

#[tokio::test]
async fn lan_pairing_start_returns_403() {
    let app = app(lan_state().await);
    let response = app
        .oneshot(with_peer(
            "POST",
            "/api/pairing/start",
            SocketAddr::from(([192, 168, 1, 20], 50_000)),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn loopback_pairing_start_returns_pin() {
    let app = app(lan_state().await);
    let response = app
        .oneshot(with_peer(
            "POST",
            "/api/pairing/start",
            SocketAddr::from(([127, 0, 0, 1], 50_000)),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let json: serde_json::Value = serde_json::from_slice(&body).expect("json");
    let pin = json["pin"].as_str().expect("pin");
    assert_eq!(pin.len(), 6, "pairing pin should stay a 6-digit code");
    assert!(pin.chars().all(|ch| ch.is_ascii_digit()));
}

#[tokio::test]
async fn lan_movies_without_bearer_returns_401() {
    let app = app(lan_state().await);
    let response = app
        .oneshot(with_peer(
            "GET",
            "/api/movies",
            SocketAddr::from(([10, 0, 0, 8], 50_000)),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn foreign_origin_on_loopback_movies_returns_401() {
    let app = app(lan_state().await);
    let response = app
        .oneshot(request_as(
            "GET",
            "/api/movies",
            SocketAddr::from(([127, 0, 0, 1], 50_000)),
            "127.0.0.1",
            Some("http://evil.example"),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn foreign_origin_on_loopback_pairing_start_returns_403() {
    let app = app(lan_state().await);
    let response = app
        .oneshot(request_as(
            "POST",
            "/api/pairing/start",
            SocketAddr::from(([127, 0, 0, 1], 50_000)),
            "127.0.0.1",
            Some("http://evil.example"),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn rebinding_host_on_loopback_movies_returns_401() {
    let app = app(lan_state().await);
    let response = app
        .oneshot(request_as(
            "GET",
            "/api/movies",
            SocketAddr::from(([127, 0, 0, 1], 50_000)),
            "evil.example",
            None,
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn desktop_origin_on_loopback_movies_returns_200() {
    for origin in trusted_desktop_origins() {
        let app = app(lan_state().await);
        let response = app
            .oneshot(request_as(
                "GET",
                "/api/movies",
                SocketAddr::from(([127, 0, 0, 1], 50_000)),
                "127.0.0.1:32400",
                Some(origin),
            ))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK, "{origin}");
    }
}

async fn local_state() -> AppState {
    let mut state = lan_state().await;
    state.lan_enabled = false;
    state
}

#[tokio::test]
async fn lan_off_rebinding_host_pairing_start_returns_403() {
    let app = app(local_state().await);
    let response = app
        .oneshot(request_as(
            "POST",
            "/api/pairing/start",
            SocketAddr::from(([127, 0, 0, 1], 50_000)),
            "evil.example",
            None,
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn lan_off_rebinding_host_movies_returns_401() {
    let app = app(local_state().await);
    let response = app
        .oneshot(request_as(
            "GET",
            "/api/movies",
            SocketAddr::from(([127, 0, 0, 1], 50_000)),
            "evil.example",
            None,
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn lan_off_rebinding_host_libraries_returns_401() {
    let app = app(local_state().await);
    let mut request = request_as(
        "POST",
        "/api/libraries",
        SocketAddr::from(([127, 0, 0, 1], 50_000)),
        "evil.example",
        None,
    );
    *request.body_mut() = Body::from(r#"{"name":"Evil","kind":"movies","path":"/tmp/evil"}"#);
    request
        .headers_mut()
        .insert("content-type", "application/json".parse().unwrap());
    let response = app.oneshot(request).await.unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn lan_off_rebinding_host_stream_returns_401() {
    let app = app(local_state().await);
    let response = app
        .oneshot(request_as(
            "GET",
            "/stream/missing",
            SocketAddr::from(([127, 0, 0, 1], 50_000)),
            "evil.example",
            None,
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn lan_off_missing_host_movies_returns_401() {
    let app = app(local_state().await);
    let mut request = Request::builder()
        .method("GET")
        .uri("/api/movies")
        .body(Body::empty())
        .unwrap();
    request
        .extensions_mut()
        .insert(ConnectInfo(SocketAddr::from(([127, 0, 0, 1], 50_000))));
    let response = app.oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn lan_off_desktop_origin_on_loopback_movies_returns_200() {
    for origin in trusted_desktop_origins() {
        let app = app(local_state().await);
        let response = app
            .oneshot(request_as(
                "GET",
                "/api/movies",
                SocketAddr::from(([127, 0, 0, 1], 50_000)),
                "127.0.0.1:32400",
                Some(origin),
            ))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK, "{origin}");
    }
}

#[tokio::test]
async fn lan_off_foreign_origin_on_loopback_movies_returns_401() {
    let app = app(local_state().await);
    let response = app
        .oneshot(request_as(
            "GET",
            "/api/movies",
            SocketAddr::from(([127, 0, 0, 1], 50_000)),
            "127.0.0.1",
            Some("http://evil.example"),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn lan_off_loopback_movies_without_bearer_returns_200() {
    let dir = tempfile::tempdir().expect("tempdir");
    let port = pick_loopback_port().await;
    let bonjour = FakeBonjour::default();
    let server = tokio::spawn(serve_with(
        connect_pool(&dir.path().join("media.db"))
            .await
            .expect("pool"),
        ServerConfig::test_loopback(port),
        bonjour.clone(),
    ));
    tokio::time::timeout(Duration::from_secs(5), bonjour.wait_settled())
        .await
        .expect("server should settle before accept");
    let addr = format!("127.0.0.1:{port}");
    wait_for_tcp(&addr).await;

    let ok_status = http_status(
        &addr,
        "GET /api/movies HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
    )
    .await;
    let blocked = http_status(
        &addr,
        "GET /api/movies HTTP/1.1\r\nHost: evil.example\r\nConnection: close\r\n\r\n",
    )
    .await;

    server.abort();
    assert!(
        ok_status.starts_with("HTTP/1.1 200"),
        "expected 200 with loopback Host, got {ok_status:?}"
    );
    assert!(
        blocked.starts_with("HTTP/1.1 401"),
        "expected 401 with rebinding Host, got {blocked:?}"
    );
}

#[tokio::test]
async fn lan_off_loopback_host_pairing_start_returns_pin() {
    let app = app(local_state().await);
    let response = app
        .oneshot(request_as(
            "POST",
            "/api/pairing/start",
            SocketAddr::from(([127, 0, 0, 1], 50_000)),
            "127.0.0.1",
            None,
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let json: serde_json::Value = serde_json::from_slice(&body).expect("json");
    let pin = json["pin"].as_str().expect("pin");
    assert_eq!(pin.len(), 6);
    assert!(pin.chars().all(|ch| ch.is_ascii_digit()));
}
