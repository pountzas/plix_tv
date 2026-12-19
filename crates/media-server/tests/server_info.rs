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

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_server::{app, server_display_name, AppState, API_VERSION};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

mod common;
use common::local;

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

#[tokio::test]
async fn get_server_returns_name_version_and_api_version() {
    let app = app(test_state().await);
    let response = app
        .oneshot(local(
            Request::builder()
                .uri("/api/server")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let json: serde_json::Value = serde_json::from_slice(&body).expect("json");
    assert_eq!(json["name"], server_display_name());
    assert_eq!(json["version"], env!("CARGO_PKG_VERSION"));
    assert_eq!(json["apiVersion"], API_VERSION);
}

#[tokio::test]
async fn lan_server_without_bearer_returns_401() {
    let mut state = test_state().await;
    state.lan_enabled = true;
    let app = app(state);
    let mut request = Request::builder()
        .uri("/api/server")
        .body(Body::empty())
        .unwrap();
    request
        .extensions_mut()
        .insert(ConnectInfo(SocketAddr::from(([10, 0, 0, 8], 50_000))));
    let response = app.oneshot(request).await.unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

fn openapi_info_version(raw: &str) -> Option<String> {
    let mut in_info = false;
    for line in raw.lines() {
        if line.starts_with("info:") {
            in_info = true;
            continue;
        }
        if in_info {
            if !line.starts_with(' ') && !line.is_empty() {
                break;
            }
            let trimmed = line.trim();
            if let Some(rest) = trimmed.strip_prefix("version:") {
                return Some(rest.trim().to_string());
            }
        }
    }
    None
}

#[test]
fn api_version_matches_openapi_yaml() {
    let manifest = env!("CARGO_MANIFEST_DIR");
    let path = std::path::Path::new(manifest).join("../../packages/api-spec/openapi.yaml");
    let raw = std::fs::read_to_string(&path).expect("read openapi.yaml");
    let spec_version = openapi_info_version(&raw).expect("openapi info.version");
    assert_eq!(spec_version, API_VERSION);
}
