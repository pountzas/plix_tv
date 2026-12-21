#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::panic,
    clippy::items_after_statements
)]

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{stable_greek_free_tv_title_id, LibraryKind};
use media_db::{
    insert_library, list_greek_free_tv_titles, replace_greek_free_tv_enabled_channels,
    upsert_greek_free_tv_title, GreekFreeTvTitleRecord, LibraryRecord,
};
use media_server::greek_free_tv::{
    default_greek_free_tv_provider, greek_free_tv_provider_with_ertflix_fixture,
    production_greek_free_tv_source, refresh_all_greek_free_tv_libraries,
    refresh_greek_free_tv_library, CompositeGreekFreeTvProvider, FixtureFileErtflixCatalogSource,
    GreekFreeTvProvider, MapGreekFreeTvHtmlFetcher,
};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::{Service, ServiceExt};

mod common;
use common::{lan_peer, local};

fn ertflix_fixture_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/greek_free_tv/ertflix_catalog.json")
}

fn ertflix_fixture_provider() -> Arc<dyn GreekFreeTvProvider + Send + Sync> {
    greek_free_tv_provider_with_ertflix_fixture(ertflix_fixture_path())
}

fn ertflix_malformed_provider() -> Arc<dyn GreekFreeTvProvider + Send + Sync> {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("ertflix-bad.json");
    std::fs::write(&path, b"{not-json").expect("write bad fixture");
    std::mem::forget(dir);
    Arc::new(CompositeGreekFreeTvProvider::new(
        production_greek_free_tv_source(),
        Arc::new(MapGreekFreeTvHtmlFetcher::new(HashMap::new())),
        Arc::new(FixtureFileErtflixCatalogSource::new(path)),
    ))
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

    let provider = ertflix_fixture_provider();
    let upserted = refresh_greek_free_tv_library(&pool, &library_id, provider.as_ref(), None, None)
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

    let provider = ertflix_fixture_provider();
    for _ in 0..2 {
        refresh_greek_free_tv_library(&pool, &library_id, provider.as_ref(), None, None)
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
    let mut state = test_state().await;
    state.greek_free_tv_provider = ertflix_fixture_provider();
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

#[tokio::test]
async fn disabled_ertflix_skipped_in_refresh_and_player_selector_config() {
    let mut state = test_state_lan().await;
    state.greek_free_tv_provider = ertflix_fixture_provider();
    let library_id = "lib-ertflix-disabled".to_string();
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
    replace_greek_free_tv_enabled_channels(&state.pool, &library_id, ["mega"])
        .await
        .expect("channels");
    upsert_greek_free_tv_title(
        &state.pool,
        &GreekFreeTvTitleRecord {
            id: stable_greek_free_tv_title_id(&library_id, "ertflix", "https://example.test/stale"),
            library_id: library_id.clone(),
            channel_id: "ertflix".to_string(),
            title: "Stale ERT".to_string(),
            official_page_url: "https://example.test/stale".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("seed ertflix");

    let upserted = refresh_greek_free_tv_library(
        &state.pool,
        &library_id,
        state.greek_free_tv_provider.as_ref(),
        None,
        None,
    )
    .await
    .expect("refresh");
    assert_eq!(upserted, 0);
    let titles = list_greek_free_tv_titles(&state.pool).await.expect("list");
    assert_eq!(titles.len(), 0);

    let mut service = app(state.clone()).into_service();
    let phone = pair_phone(&mut service, &state).await;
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
    assert!(config["channels"]["ertflix"].is_null());
    assert_eq!(config["channels"]["mega"]["playMode"], "webview");
}

#[tokio::test]
async fn malformed_ertflix_fixture_keeps_cache_and_scan_succeeds() {
    let mut state = test_state().await;
    state.greek_free_tv_provider = ertflix_malformed_provider();
    let library_id = "lib-ertflix-bad-fixture".to_string();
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
    let cached_id =
        stable_greek_free_tv_title_id(&library_id, "ertflix", "https://example.test/cached");
    upsert_greek_free_tv_title(
        &state.pool,
        &GreekFreeTvTitleRecord {
            id: cached_id.clone(),
            library_id: library_id.clone(),
            channel_id: "ertflix".to_string(),
            title: "Cached".to_string(),
            official_page_url: "https://example.test/cached".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("seed");

    let upserted = refresh_greek_free_tv_library(
        &state.pool,
        &library_id,
        state.greek_free_tv_provider.as_ref(),
        None,
        None,
    )
    .await
    .expect("refresh");
    assert_eq!(upserted, 0);
    let titles = list_greek_free_tv_titles(&state.pool).await.expect("list");
    assert_eq!(titles.len(), 1);
    assert_eq!(titles[0].id, cached_id);

    refresh_all_greek_free_tv_libraries(
        &state.pool,
        state.greek_free_tv_provider.as_ref(),
        None,
        None,
    )
    .await;
    let titles = list_greek_free_tv_titles(&state.pool)
        .await
        .expect("list after refresh_all");
    assert_eq!(titles.len(), 1);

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
}

#[tokio::test]
async fn fixture_file_source_reads_checked_in_catalog() {
    let provider = greek_free_tv_provider_with_ertflix_fixture(ertflix_fixture_path());
    let rows = provider
        .fetch_channel_catalog("ertflix")
        .await
        .expect("fixture");
    assert_eq!(rows.len(), 2);
    let _ = default_greek_free_tv_provider();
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
