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
use std::time::Duration;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use media_core::LibraryKind;
use media_core::{DeviceEvent, DeviceKind, PairingPin};
use media_db::{insert_device, insert_library, DeviceRecord, LibraryRecord};
use media_server::{app, AppState, DeviceHub};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;

mod common;
use common::{lan_peer, local};
use tower::ServiceExt;

const FAKE_JPEG: &[u8] = b"\xff\xd8fake";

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
        .expect("pairing ready")
        .call(lan_peer(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(format!(
                    r#"{{"pin":"123456","deviceName":"{name}","deviceKind":"tv"}}"#
                )))
                .unwrap(),
        ))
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

async fn issue_ticket<S>(service: &mut S, token: &str) -> (StatusCode, serde_json::Value)
where
    S: Service<Request<Body>, Response = Response, Error = Infallible> + Send,
    S::Future: Send,
{
    let response = ServiceExt::<Request<Body>>::ready(&mut *service)
        .await
        .expect("media access ready")
        .call(lan_peer(
            Request::builder()
                .method("POST")
                .uri("/api/media-access")
                .header("authorization", format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .expect("media access response");
    let status = response.status();
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .unwrap_or(serde_json::Value::Null);
    (status, body)
}

async fn seed_tv(state: &AppState, id: &str) {
    insert_device(
        &state.pool,
        &DeviceRecord {
            id: id.to_string(),
            name: id.to_string(),
            kind: DeviceKind::Tv,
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

async fn seed_file(state: &AppState, media_id: &str) {
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-1".to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: "/media/movies".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/tiny.bin");
    sqlx::query(
        "INSERT INTO media_files (id, library_id, path, movie_id, episode_id) VALUES (?, 'lib-1', ?, NULL, NULL)",
    )
    .bind(media_id)
    .bind(path.to_str().unwrap())
    .execute(&state.pool)
    .await
    .expect("insert media");
}

#[tokio::test]
async fn post_media_access_without_bearer_is_unauthorized_when_lan_on() {
    let state = test_state_lan().await;
    let response = app(state)
        .oneshot(lan_peer(
            Request::builder()
                .method("POST")
                .uri("/api/media-access")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn post_media_access_issues_ticket() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room").await;

    let (status, body) = issue_ticket(&mut service, &tv.token).await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["ticket"].as_str().is_some());
    assert!(body["expiresAt"].as_str().is_some());
}

#[tokio::test]
async fn get_image_with_access_ticket_when_lan_on() {
    let state = test_state_lan().await;
    state.posters.insert("poster-1", FAKE_JPEG.to_vec());
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room").await;
    let (_, access) = issue_ticket(&mut service, &tv.token).await;
    let ticket = access["ticket"].as_str().expect("ticket");

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(lan_peer(
            Request::builder()
                .uri(format!("/images/poster-1?accessTicket={ticket}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], FAKE_JPEG);
}

#[tokio::test]
async fn device_bearer_in_access_ticket_query_is_unauthorized() {
    let state = test_state_lan().await;
    state.posters.insert("poster-1", FAKE_JPEG.to_vec());
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room").await;

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(lan_peer(
            Request::builder()
                .uri(format!("/images/poster-1?accessTicket={}", tv.token))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn expired_access_ticket_is_unauthorized() {
    let state = test_state_lan().await;
    state.posters.insert("poster-1", FAKE_JPEG.to_vec());
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room").await;
    let (_, access) = issue_ticket(&mut service, &tv.token).await;
    let ticket = access["ticket"].as_str().expect("ticket").to_string();
    state.media_tickets.expire_all();

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(lan_peer(
            Request::builder()
                .uri(format!("/images/poster-1?accessTicket={ticket}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn events_poll_returns_queued_play() {
    let state = test_state_lan().await;
    seed_tv(&state, "tv-1").await;
    let mut service = app(state.clone()).into_service();
    state.hub.record_poll("tv-1");
    state
        .hub
        .send(
            "tv-1",
            DeviceEvent::Play {
                session_id: "s1".into(),
                url: "/stream/abc".into(),
                start_position_ms: 0,
            },
        )
        .await
        .expect("queue play");

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(local(
            Request::builder()
                .uri("/api/devices/tv-1/events/poll")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("poll json");
    let events = body["events"].as_array().expect("events array");
    assert_eq!(events.len(), 1);
    assert_eq!(events[0]["type"], "Play");
    assert_eq!(events[0]["url"], "/stream/abc");
}

#[tokio::test]
async fn polling_tv_counts_as_connected_for_targeted_session() {
    let mut state = test_state_lan().await;
    state.hub = DeviceHub::with_poll_grace(Duration::from_millis(200));
    state.event_poll_wait_max = Duration::from_millis(20);
    seed_file(&state, "abc").await;
    seed_tv(&state, "tv-1").await;
    state.hub.record_poll("tv-1");

    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"abc","mediaKind":"movie","targetDeviceId":"tv-1"}"#,
                ))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);

    tokio::time::sleep(Duration::from_millis(250)).await;
    let response = app(state)
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mediaId":"abc","mediaKind":"movie","targetDeviceId":"tv-1"}"#,
                ))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
}

#[tokio::test]
async fn post_media_access_on_loopback_without_bearer_is_unauthorized() {
    let state = test_state_lan().await;
    let response = app(state)
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/media-access")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn events_poll_with_own_access_ticket_is_ok() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room").await;
    let (_, access) = issue_ticket(&mut service, &tv.token).await;
    let ticket = access["ticket"].as_str().expect("ticket");

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(lan_peer(
            Request::builder()
                .uri(format!(
                    "/api/devices/{}/events/poll?accessTicket={ticket}",
                    tv.id
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
}

#[tokio::test]
async fn events_poll_with_other_device_access_ticket_is_forbidden() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let tv1 = pair_device(&mut service, &state, "Bedroom").await;
    let tv2 = pair_device(&mut service, &state, "Kitchen").await;
    let (_, access) = issue_ticket(&mut service, &tv1.token).await;
    let ticket = access["ticket"].as_str().expect("ticket");

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(lan_peer(
            Request::builder()
                .uri(format!(
                    "/api/devices/{}/events/poll?accessTicket={ticket}",
                    tv2.id
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn access_ticket_on_non_ticketed_route_is_unauthorized() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room").await;
    let (_, access) = issue_ticket(&mut service, &tv.token).await;
    let ticket = access["ticket"].as_str().expect("ticket");

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(lan_peer(
            Request::builder()
                .uri(format!("/api/movies?accessTicket={ticket}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn unpair_revokes_issued_media_access_ticket() {
    let state = test_state_lan().await;
    state.posters.insert("poster-1", FAKE_JPEG.to_vec());
    let mut service = app(state.clone()).into_service();
    let tv = pair_device(&mut service, &state, "Living room").await;
    let (_, access) = issue_ticket(&mut service, &tv.token).await;
    let ticket = access["ticket"].as_str().expect("ticket").to_string();

    let delete = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(lan_peer(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/devices/{}", tv.id))
                .header("authorization", format!("Bearer {}", tv.token))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(delete.status(), StatusCode::NO_CONTENT);

    let response = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .unwrap()
        .call(lan_peer(
            Request::builder()
                .uri(format!("/images/poster-1?accessTicket={ticket}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}
