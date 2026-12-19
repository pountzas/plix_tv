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
use media_core::{LibraryKind, PairingPin};
use media_db::{insert_library, list_devices, list_libraries, LibraryRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;

mod common;
use common::{lan_peer, local};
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

struct PairedDevice {
    id: String,
    token: String,
}

async fn pair_device<S>(service: &mut S, state: &AppState, name: &str) -> PairedDevice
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
                    r#"{{"pin":"123456","deviceName":"{name}","deviceKind":"phone"}}"#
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

fn bearer_request(method: &str, uri: &str, token: &str, body: Option<&str>) -> Request<Body> {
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

fn movies_fixture_path() -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../media-core/tests/fixtures/lib/Movies")
}

async fn seed_library(state: &AppState) -> String {
    let library_id = "lib-admin-test".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Movies".to_string(),
            kind: LibraryKind::Movies,
            path: movies_fixture_path().to_string_lossy().into_owned(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");
    library_id
}

#[tokio::test]
async fn bearer_cannot_create_library() {
    let state = test_state_lan().await;
    let mut app = app(state.clone()).into_service();
    let tv = pair_device(&mut app, &state, "TV").await;

    let response = app
        .call(bearer_request(
            "POST",
            "/api/libraries",
            &tv.token,
            Some(r#"{"name":"Evil","kind":"movies","path":"/tmp/evil"}"#),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
    let _ = response.into_body().collect().await;
    let libraries = list_libraries(&state.pool).await.expect("list libraries");
    assert_eq!(libraries.len(), 0);
}

#[tokio::test]
async fn trusted_local_can_create_library() {
    let state = test_state_lan().await;
    let mut app = app(state).into_service();

    let response = app
        .call(local(
            Request::builder()
                .method("POST")
                .uri("/api/libraries")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"name":"Films","kind":"movies","path":"/media/movies"}"#,
                ))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let _ = response.into_body().collect().await;
}

#[tokio::test]
async fn bearer_cannot_scan_library() {
    let state = test_state_lan().await;
    let library_id = seed_library(&state).await;
    let mut app = app(state.clone()).into_service();
    let tv = pair_device(&mut app, &state, "TV").await;

    let response = app
        .call(bearer_request(
            "POST",
            &format!("/api/libraries/{library_id}/scan"),
            &tv.token,
            None,
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
    let _ = response.into_body().collect().await;
}

#[tokio::test]
async fn trusted_local_can_scan_library() {
    let state = test_state_lan().await;
    let library_id = seed_library(&state).await;
    let app = app(state);

    let response = app
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let _ = response.into_body().collect().await;
}

#[tokio::test]
async fn bearer_cannot_delete_other_device() {
    let state = test_state_lan().await;
    let mut app = app(state.clone()).into_service();
    let victim = pair_device(&mut app, &state, "Victim TV").await;
    let phone = pair_device(&mut app, &state, "Phone").await;

    let response = app
        .call(bearer_request(
            "DELETE",
            &format!("/api/devices/{}", victim.id),
            &phone.token,
            None,
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
    let _ = response.into_body().collect().await;
    let devices = list_devices(&state.pool).await.expect("list devices");
    assert!(
        devices.iter().any(|device| device.id == victim.id),
        "victim device must remain after forbidden delete"
    );
}

#[tokio::test]
async fn bearer_can_delete_self() {
    let state = test_state_lan().await;
    let mut app = app(state.clone()).into_service();
    let phone = pair_device(&mut app, &state, "Phone").await;

    let response = app
        .call(bearer_request(
            "DELETE",
            &format!("/api/devices/{}", phone.id),
            &phone.token,
            None,
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    let _ = response.into_body().collect().await;

    let libraries = app
        .call(bearer_request("GET", "/api/libraries", &phone.token, None))
        .await
        .unwrap();
    assert_eq!(libraries.status(), StatusCode::UNAUTHORIZED);
    let _ = libraries.into_body().collect().await;
}

#[tokio::test]
async fn trusted_local_can_delete_any_device() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let victim = pair_device(&mut service, &state, "Victim TV").await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/devices/{}", victim.id))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    let _ = response.into_body().collect().await;
}
