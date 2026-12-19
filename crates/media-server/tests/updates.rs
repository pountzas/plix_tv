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
use std::fs;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::PairingPin;
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;
use tower::ServiceExt;

mod common;
use common::{lan_peer, local};

const SAMPLE_MANIFEST: &str = r#"{
  "versionName": "1.2.3",
  "versionCode": 42,
  "sha256": "abc",
  "size": 11,
  "fileName": "plix-tv.apk",
  "minSdk": 21
}"#;

const APK_BYTES: &[u8] = b"fake-apk!!!";

struct TestEnv {
    state: AppState,
    _data_dir: tempfile::TempDir,
}

async fn test_env() -> TestEnv {
    let data_dir = tempfile::tempdir().expect("tempdir");
    let db_path = data_dir.path().join("media.db");
    let updates_dir = data_dir.path().join("updates");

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
    state.updates_dir = updates_dir;
    TestEnv {
        state,
        _data_dir: data_dir,
    }
}

fn write_android_tv_release(updates_dir: &std::path::Path) {
    let app_dir = updates_dir.join("android-tv");
    fs::create_dir_all(&app_dir).expect("mkdir android-tv");
    fs::write(app_dir.join("manifest.json"), SAMPLE_MANIFEST).expect("manifest");
    fs::write(app_dir.join("plix-tv.apk"), APK_BYTES).expect("apk");
}

fn write_android_tv_manifest(updates_dir: &std::path::Path, manifest: &str) {
    let app_dir = updates_dir.join("android-tv");
    fs::create_dir_all(&app_dir).expect("mkdir android-tv");
    fs::write(app_dir.join("manifest.json"), manifest).expect("manifest");
}

async fn pair_token(state: &AppState) -> String {
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "654321".into(),
        expires_at_unix: u64::MAX,
    });
    let mut server = app(state.clone()).into_service();
    let response = ServiceExt::<Request<Body>>::ready(&mut server)
        .await
        .unwrap()
        .call(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"654321","deviceName":"TV","deviceKind":"tv"}"#,
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    body["token"].as_str().expect("token").to_string()
}

#[tokio::test]
async fn updates_manifest_returns_json_when_present() {
    let env = test_env().await;
    write_android_tv_release(env.state.updates_dir.as_path());

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/api/updates/android-tv")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(body["versionName"], "1.2.3");
    assert_eq!(body["versionCode"], 42);
    assert_eq!(body["fileName"], "plix-tv.apk");
    assert_eq!(body["size"], 11);
}

#[tokio::test]
async fn updates_manifest_returns_204_when_missing() {
    let env = test_env().await;

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/api/updates/android-tv")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(body.len(), 0);
}

#[tokio::test]
async fn updates_apk_download_full_body_and_content_type() {
    let env = test_env().await;
    write_android_tv_release(env.state.updates_dir.as_path());

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/updates/android-tv/plix-tv.apk")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(
        response
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok()),
        Some("application/vnd.android.package-archive")
    );
    assert_eq!(
        response
            .headers()
            .get("content-length")
            .and_then(|v| v.to_str().ok()),
        Some("11")
    );
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], APK_BYTES);
}

#[tokio::test]
async fn updates_apk_download_range_bytes() {
    let env = test_env().await;
    write_android_tv_release(env.state.updates_dir.as_path());

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/updates/android-tv/plix-tv.apk")
                .header("range", "bytes=0-4")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::PARTIAL_CONTENT);
    assert_eq!(
        response
            .headers()
            .get("content-range")
            .and_then(|v| v.to_str().ok()),
        Some("bytes 0-4/11")
    );
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], &APK_BYTES[..5]);
}

#[tokio::test]
async fn updates_manifest_without_bearer_on_lan_returns_401() {
    let mut env = test_env().await;
    env.state.lan_enabled = true;
    write_android_tv_release(env.state.updates_dir.as_path());

    let response = app(env.state)
        .oneshot(
            Request::builder()
                .uri("/api/updates/android-tv")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn updates_apk_without_bearer_on_lan_returns_401() {
    let mut env = test_env().await;
    env.state.lan_enabled = true;
    write_android_tv_release(env.state.updates_dir.as_path());

    let response = app(env.state)
        .oneshot(
            Request::builder()
                .uri("/updates/android-tv/plix-tv.apk")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn updates_apk_with_bearer_on_lan_returns_file() {
    let mut env = test_env().await;
    env.state.lan_enabled = true;
    write_android_tv_release(env.state.updates_dir.as_path());
    let token = pair_token(&env.state).await;

    let response = app(env.state)
        .oneshot(lan_peer(
            Request::builder()
                .uri("/updates/android-tv/plix-tv.apk")
                .header("authorization", format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], APK_BYTES);
}

#[tokio::test]
async fn updates_apk_rejects_path_traversal_in_file_name() {
    let env = test_env().await;
    write_android_tv_release(env.state.updates_dir.as_path());

    for uri in [
        "/updates/android-tv/../manifest.json",
        "/updates/android-tv/..%2Fmanifest.json",
        "/updates/android-tv/sub%2Fplix-tv.apk",
    ] {
        let response = app(env.state.clone())
            .oneshot(local(
                Request::builder().uri(uri).body(Body::empty()).unwrap(),
            ))
            .await
            .unwrap();
        assert!(
            response.status() == StatusCode::BAD_REQUEST
                || response.status() == StatusCode::NOT_FOUND,
            "expected 400/404 for {uri}, got {}",
            response.status()
        );
    }
}

#[tokio::test]
async fn updates_apk_rejects_file_not_listed_in_manifest() {
    let env = test_env().await;
    write_android_tv_release(env.state.updates_dir.as_path());
    fs::write(
        env.state.updates_dir.join("android-tv/other.apk"),
        APK_BYTES,
    )
    .expect("extra apk");

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/updates/android-tv/other.apk")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert!(
        response.status() == StatusCode::BAD_REQUEST || response.status() == StatusCode::NOT_FOUND
    );
}

#[tokio::test]
async fn updates_manifest_malformed_json_returns_500() {
    let env = test_env().await;
    write_android_tv_manifest(env.state.updates_dir.as_path(), "{ not valid json");

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/api/updates/android-tv")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn updates_apk_malformed_manifest_returns_500() {
    let env = test_env().await;
    write_android_tv_manifest(env.state.updates_dir.as_path(), "{ not valid json");

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/updates/android-tv/plix-tv.apk")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn updates_manifest_unsafe_file_name_in_manifest_returns_500() {
    let env = test_env().await;
    write_android_tv_manifest(
        env.state.updates_dir.as_path(),
        r#"{
  "versionName": "1.0.0",
  "versionCode": 1,
  "sha256": "abc",
  "size": 11,
  "fileName": "../evil.apk",
  "minSdk": 21
}"#,
    );

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/api/updates/android-tv")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn updates_apk_unsafe_file_name_in_manifest_returns_500() {
    let env = test_env().await;
    write_android_tv_manifest(
        env.state.updates_dir.as_path(),
        r#"{
  "versionName": "1.0.0",
  "versionCode": 1,
  "sha256": "abc",
  "size": 11,
  "fileName": "sub/plix-tv.apk",
  "minSdk": 21
}"#,
    );

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/updates/android-tv/plix-tv.apk")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn updates_manifest_unknown_app_returns_404() {
    let env = test_env().await;

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/api/updates/desktop")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn updates_apk_unknown_app_returns_404() {
    let env = test_env().await;

    let response = app(env.state)
        .oneshot(local(
            Request::builder()
                .uri("/updates/desktop/plix-tv.apk")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}
