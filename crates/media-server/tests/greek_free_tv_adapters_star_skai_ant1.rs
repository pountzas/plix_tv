#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::panic,
    clippy::items_after_statements
)]

use std::collections::HashMap;
use std::convert::Infallible;

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use media_core::LibraryKind;
use media_db::{insert_library, LibraryRecord};
use std::sync::Arc;

use media_server::greek_free_tv::{
    ant1, skai, star, CompositeGreekFreeTvProvider, DeferredErtflixCatalogSource,
    FixtureGreekFreeTvSource, GreekFreeTvProvider, MapGreekFreeTvHtmlFetcher,
};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::{Service, ServiceExt};

mod common;
use common::lan_peer;

const STAR_FIXTURE: &str = r#"
<html><body>
<script type="application/json" id="plix-greek-free-tv-catalog">
{"items":[{"title":"First Dates","url":"https://www.star.gr/tv/series/10001-first-dates/","poster":"https://example.test/star.jpg"}]}
</script>
</body></html>"#;

const SKAI_FIXTURE: &str = r#"
<html><body>
<script type="application/json" id="plix-greek-free-tv-catalog">
{"items":[{"title":"Καλημέρα","url":"https://www.skai.gr/tv/show/kalimera/episode/1","poster":"https://example.test/skai.jpg"}]}
</script>
</body></html>"#;

const ANT1_FIXTURE: &str = r#"
<html><body>
<script type="application/json" id="plix-greek-free-tv-catalog">
{"items":[
  {"title":"Free episode","url":"https://www.antenna.gr/webtv/show/1/episode/2"},
  {"title":"Plus gated","url":"https://www.antenna.gr/ant1plus/show/secret"}
]}
</script>
</body></html>"#;

fn fixture_fetcher() -> MapGreekFreeTvHtmlFetcher {
    MapGreekFreeTvHtmlFetcher::new(HashMap::from([
        (star::CATALOG_URL.to_string(), STAR_FIXTURE.to_string()),
        (skai::CATALOG_URL.to_string(), SKAI_FIXTURE.to_string()),
        (ant1::CATALOG_URL.to_string(), ANT1_FIXTURE.to_string()),
    ]))
}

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

async fn json_body(response: axum::response::Response) -> serde_json::Value {
    serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap()
}

#[tokio::test]
async fn composite_provider_parses_star_skai_ant1_fixtures() {
    let provider = CompositeGreekFreeTvProvider::new(
        Arc::new(FixtureGreekFreeTvSource::new()),
        Arc::new(fixture_fetcher()),
        Arc::new(DeferredErtflixCatalogSource),
    );
    let star_rows = provider
        .fetch_channel_catalog("star")
        .await
        .expect("star catalog");
    assert_eq!(star_rows.len(), 1);
    assert!(star_rows[0].poster_image_id.is_some());

    let skai_rows = provider
        .fetch_channel_catalog("skai")
        .await
        .expect("skai catalog");
    assert_eq!(skai_rows.len(), 1);

    let ant1_rows = provider
        .fetch_channel_catalog("ant1")
        .await
        .expect("ant1 catalog");
    assert_eq!(ant1_rows.len(), 1);
    assert!(!ant1_rows[0]
        .official_page_url
        .to_ascii_lowercase()
        .contains("ant1plus"));
}

#[tokio::test]
async fn scan_upserts_star_skai_ant1_fixture_catalog() {
    let state = test_state().await;
    let library_id = "lib-gftv-wave1b".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "GR wave1b".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(
        &state.pool,
        &library_id,
        &["star", "skai", "ant1"],
    )
    .await
    .expect("channels");

    let provider = CompositeGreekFreeTvProvider::new(
        Arc::new(FixtureGreekFreeTvSource::new()),
        Arc::new(fixture_fetcher()),
        Arc::new(DeferredErtflixCatalogSource),
    );
    let upserted = media_server::greek_free_tv::refresh_greek_free_tv_library(
        &state.pool,
        &library_id,
        &provider,
        None,
        None,
    )
    .await
    .expect("refresh");
    assert_eq!(upserted, 3);

    let rows = media_db::list_greek_free_tv_titles(&state.pool)
        .await
        .expect("list");
    assert_eq!(rows.len(), 3);
    let channels: Vec<_> = rows.iter().map(|row| row.channel_id.as_str()).collect();
    for id in ["ant1", "skai", "star"] {
        assert!(channels.contains(&id), "missing channel {id}");
    }
}

struct PairedDevice {
    token: String,
}

async fn pair_phone<S>(service: &mut S, state: &AppState) -> PairedDevice
where
    S: Service<Request<Body>, Response = Response, Error = Infallible> + Send,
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

#[tokio::test]
async fn player_selector_config_includes_star_skai_ant1_webview() {
    let mut state = test_state().await;
    state.lan_enabled = true;
    let mut service = app(state.clone()).into_service();
    let phone = pair_phone(&mut service, &state).await;
    let library_id = "lib-gftv-selectors".to_string();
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
    media_db::replace_greek_free_tv_enabled_channels(
        &state.pool,
        &library_id,
        &["star", "skai", "ant1"],
    )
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
    for id in ["star", "skai", "ant1"] {
        assert_eq!(config["channels"][id]["playMode"], "webview");
    }
}
