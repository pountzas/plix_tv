#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::panic,
    clippy::items_after_statements
)]

use std::path::PathBuf;

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{stable_greek_free_tv_title_id, LibraryKind};
use media_db::{
    insert_library, list_greek_free_tv_titles, replace_greek_free_tv_enabled_channels,
    LibraryRecord,
};
use media_server::{app, greek_free_tv::default_greek_free_tv_provider, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::{Service, ServiceExt};

mod common;
use common::{lan_peer, local};

fn ertflix_fixture_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/greek_free_tv/ertflix_catalog.json")
}

async fn migrated_pool() -> SqlitePool {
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
    pool
}

async fn test_state() -> AppState {
    AppState::new(migrated_pool().await)
}

async fn json_body(response: axum::response::Response) -> serde_json::Value {
    serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap()
}

#[tokio::test]
async fn refresh_upserts_ertflix_catalog_from_fixture() {
    // SAFETY: single-threaded test; cleared in guard drop.
    unsafe {
        std::env::set_var(
            "PLIX_ERTFLIX_CATALOG_FIXTURE",
            ertflix_fixture_path().display().to_string(),
        );
    }
    let _guard = fixture_env_guard();

    let pool = migrated_pool().await;
    let library_id = "lib-ertflix-refresh".to_string();
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "ERT".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    replace_greek_free_tv_enabled_channels(&pool, &library_id, ["ertflix"])
        .await
        .expect("channels");

    let provider = default_greek_free_tv_provider();
    let upserted = media_server::greek_free_tv::refresh_greek_free_tv_library(
        &pool,
        &library_id,
        provider.as_ref(),
    )
    .await
    .expect("refresh");
    assert_eq!(upserted, 2);

    let titles = list_greek_free_tv_titles(&pool).await.expect("list");
    assert_eq!(titles.len(), 2);
    assert!(titles
        .iter()
        .all(|row| row.channel_id == "ertflix" && row.poster_image_id.is_some()));
    assert!(titles
        .iter()
        .any(|row| { row.official_page_url == "https://www.ertflix.gr/en/vod/heritage-1" }));
}

#[tokio::test]
async fn refresh_ertflix_twice_keeps_stable_title_count() {
    unsafe {
        std::env::set_var(
            "PLIX_ERTFLIX_CATALOG_FIXTURE",
            ertflix_fixture_path().display().to_string(),
        );
    }
    let _guard = fixture_env_guard();

    let pool = migrated_pool().await;
    let library_id = "lib-ertflix-dedup".to_string();
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "ERT".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    replace_greek_free_tv_enabled_channels(&pool, &library_id, ["ertflix"])
        .await
        .expect("channels");

    let provider = default_greek_free_tv_provider();
    for _ in 0..2 {
        media_server::greek_free_tv::refresh_greek_free_tv_library(
            &pool,
            &library_id,
            provider.as_ref(),
        )
        .await
        .expect("refresh");
    }
    let titles = list_greek_free_tv_titles(&pool).await.expect("list");
    assert_eq!(titles.len(), 2);
    let expected_id = stable_greek_free_tv_title_id(
        &library_id,
        "ertflix",
        "https://www.ertflix.gr/en/vod/heritage-1",
    );
    assert!(titles
        .iter()
        .any(|row| row.id == expected_id && row.title == "Η πολιτιστική κληρονομιά"));
}

#[tokio::test]
async fn scan_ertflix_library_succeeds_with_fixture_catalog() {
    unsafe {
        std::env::set_var(
            "PLIX_ERTFLIX_CATALOG_FIXTURE",
            ertflix_fixture_path().display().to_string(),
        );
    }
    let _guard = fixture_env_guard();

    let state = test_state().await;
    let library_id = "lib-ertflix-scan".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "ERT".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    replace_greek_free_tv_enabled_channels(&state.pool, &library_id, ["ertflix"])
        .await
        .expect("channels");

    let response = app(state.clone())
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
    let summary = json_body(response).await;
    assert_eq!(summary["filesSeen"], 2);
}

#[tokio::test]
async fn player_selector_config_exposes_ertflix_handoff_package() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let phone = pair_phone(&mut service, &state).await;
    let library_id = "lib-ertflix-handoff".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "GR".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    replace_greek_free_tv_enabled_channels(&state.pool, &library_id, ["ertflix"])
        .await
        .expect("channels");

    let response = service
        .call(lan_peer(
            Request::builder()
                .uri("/api/greek-free-tv/player-selector-config")
                .header(header::AUTHORIZATION, format!("Bearer {}", phone.token))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let config = json_body(response).await;
    assert_eq!(config["channels"]["ertflix"]["playMode"], "handoff");
    assert_eq!(
        config["channels"]["ertflix"]["androidTvAppPackage"],
        "com.ertflix.app"
    );
}

struct FixtureEnvGuard;

impl Drop for FixtureEnvGuard {
    fn drop(&mut self) {
        unsafe {
            std::env::remove_var("PLIX_ERTFLIX_CATALOG_FIXTURE");
        }
    }
}

fn fixture_env_guard() -> FixtureEnvGuard {
    FixtureEnvGuard
}

async fn test_state_lan() -> AppState {
    let mut state = test_state().await;
    state.lan_enabled = true;
    state
}

struct PairedDevice {
    token: String,
}

async fn pair_phone<S>(service: &mut S, state: &AppState) -> PairedDevice
where
    S: tower::Service<
            Request<Body>,
            Response = axum::response::Response,
            Error = std::convert::Infallible,
        > + Send,
    S::Future: Send,
{
    use media_core::PairingPin;

    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let response = ServiceExt::<Request<Body>>::ready(service)
        .await
        .expect("ready")
        .call(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"123456","deviceName":"Phone","deviceKind":"phone"}"#,
                ))
                .unwrap(),
        )
        .await
        .expect("pair");
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    PairedDevice {
        token: body["token"].as_str().unwrap().to_string(),
    }
}
