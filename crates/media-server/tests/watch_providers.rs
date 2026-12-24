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
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::extract::{Request, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use http_body_util::BodyExt;
use media_core::{encode_path_segment, stable_episode_id, stable_season_id, LibraryKind};
use media_db::{
    get_watch_provider_cache, insert_library, upsert_movie, upsert_show_tree, EpisodeRecord,
    LibraryRecord, MovieRecord, SeasonRecord, ShowRecord, WatchCatalogKind,
};
use media_server::{app, AppState, TmdbClient};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tokio::net::TcpListener;
use tower::ServiceExt;

mod common;
use common::{lan_peer, local};

const TMDB_MOVIE_ID: i32 = 949;
const TMDB_SHOW_ID: i32 = 136_315;
const FAKE_LOGO: &[u8] = b"\xff\xd8provider-logo";

#[derive(Clone)]
struct FakeTmdb {
    watch_hits: Arc<AtomicUsize>,
    logo_hits: Arc<AtomicUsize>,
    unauthorized: bool,
    fail_watch_requests: Arc<AtomicBool>,
    fail_first_logo: Arc<AtomicBool>,
}

async fn watch_movie(State(state): State<FakeTmdb>, request: Request) -> Response {
    state.watch_hits.fetch_add(1, Ordering::SeqCst);
    if state.unauthorized || state.fail_watch_requests.load(Ordering::SeqCst) {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    }
    assert_eq!(
        request
            .headers()
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok()),
        Some("Bearer test-tmdb-token")
    );
    let body = r#"{
      "id": 949,
      "results": {
        "GR": {
          "link": "https://www.themoviedb.org/movie/949-watch?locale=GR",
          "flatrate": [{"logo_path": "/provider-logo.jpg","provider_id":8,"provider_name":"Netflix","display_priority":1}],
          "rent": [{"provider_id":2,"provider_name":"Apple TV"}],
          "buy": [{"provider_id":9,"provider_name":"Amazon"}]
        },
        "US": {
          "link": "https://www.themoviedb.org/movie/949-watch?locale=US",
          "flatrate": [{"logo_path": "/provider-logo.jpg","provider_id":384,"provider_name":"Max","display_priority":2}]
        }
      }
    }"#;
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/json")],
        Body::from(body),
    )
        .into_response()
}

async fn watch_tv(State(state): State<FakeTmdb>, request: Request) -> Response {
    state.watch_hits.fetch_add(1, Ordering::SeqCst);
    if state.fail_watch_requests.load(Ordering::SeqCst) {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    }
    assert_eq!(
        request
            .headers()
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok()),
        Some("Bearer test-tmdb-token")
    );
    let body = r#"{"id":136315,"results":{"GR":{"link":"https://www.themoviedb.org/tv/136315/watch?locale=GR","flatrate":[{"logo_path":"/provider-logo.jpg","provider_id":119,"provider_name":"Amazon Prime Video","display_priority":3}]}}}"#;
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/json")],
        Body::from(body),
    )
        .into_response()
}

async fn provider_logo(State(state): State<FakeTmdb>) -> Response {
    let attempt = state.logo_hits.fetch_add(1, Ordering::SeqCst);
    if state.fail_first_logo.load(Ordering::SeqCst) && attempt == 0 {
        return StatusCode::NOT_FOUND.into_response();
    }
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "image/jpeg")],
        Body::from(FAKE_LOGO),
    )
        .into_response()
}

async fn spawn_tmdb_fake() -> (TmdbClient, FakeTmdbControls) {
    let watch_hits = Arc::new(AtomicUsize::new(0));
    let logo_hits = Arc::new(AtomicUsize::new(0));
    let fail_watch_requests = Arc::new(AtomicBool::new(false));
    let fail_first_logo = Arc::new(AtomicBool::new(false));
    let controls = FakeTmdbControls {
        watch_hits: watch_hits.clone(),
        logo_hits: logo_hits.clone(),
        fail_watch_requests: fail_watch_requests.clone(),
        fail_first_logo: fail_first_logo.clone(),
    };
    let state = FakeTmdb {
        watch_hits,
        logo_hits,
        unauthorized: false,
        fail_watch_requests,
        fail_first_logo,
    };
    let app = Router::new()
        .route("/movie/{id}/watch/providers", get(watch_movie))
        .route("/tv/{id}/watch/providers", get(watch_tv))
        .route("/provider-logo.jpg", get(provider_logo))
        .with_state(state);
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("addr");
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let base = format!("http://{addr}");
    let client = TmdbClient::with_bases(&base, &base, Some("test-tmdb-token".into()));
    (client, controls)
}

#[derive(Clone)]
struct FakeTmdbControls {
    watch_hits: Arc<AtomicUsize>,
    #[allow(dead_code)] // Logo fetch counter reserved for upcoming provider logo coverage.
    logo_hits: Arc<AtomicUsize>,
    fail_watch_requests: Arc<AtomicBool>,
    fail_first_logo: Arc<AtomicBool>,
}

async fn migrated_pool() -> SqlitePool {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);
    let pool = SqlitePool::connect_with(
        SqliteConnectOptions::new()
            .filename(&db_path)
            .create_if_missing(true),
    )
    .await
    .expect("connect");
    sqlx::migrate!("../media-db/migrations")
        .run(&pool)
        .await
        .expect("migrate");
    pool
}

async fn lan_state_with_tmdb() -> (AppState, FakeTmdbControls) {
    let pool = migrated_pool().await;
    let (tmdb, controls) = spawn_tmdb_fake().await;
    let mut state = AppState::new(pool);
    state.lan_enabled = true;
    state.tmdb = Arc::new(tmdb);
    state.artwork = state.tmdb.clone();
    (state, controls)
}

async fn seed_movie(state: &AppState, movie_id: &str, tmdb_id: Option<i32>) {
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-movies".to_string(),
            name: "Movies".to_string(),
            kind: LibraryKind::Movies,
            path: "/movies".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("library");
    upsert_movie(
        &state.pool,
        &MovieRecord {
            id: movie_id.to_string(),
            library_id: "lib-movies".to_string(),
            title: "Heat".to_string(),
            year: Some(1995),
            tmdb_id,
            pegi_age: None,
        },
    )
    .await
    .expect("movie");
}

async fn seed_show(state: &AppState, show_id: &str, tmdb_id: Option<i32>) {
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-tv".to_string(),
            name: "TV".to_string(),
            kind: LibraryKind::Tv,
            path: "/tv".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("library");
    let show = ShowRecord {
        id: show_id.to_string(),
        library_id: "lib-tv".to_string(),
        title: "The Bear".to_string(),
        tmdb_id,
        pegi_age: None,
    };
    let season_id = stable_season_id(show_id, 1);
    let season = SeasonRecord {
        id: season_id.clone(),
        show_id: show_id.to_string(),
        season_number: 1,
    };
    let episode = EpisodeRecord {
        id: stable_episode_id(&season_id, 1),
        season_id,
        episode_number: 1,
        title: Some("Pilot".into()),
    };
    upsert_show_tree(&state.pool, &show, &season, &episode)
        .await
        .expect("show");
}

async fn pair_token(state: &AppState) -> String {
    use media_core::PairingPin;
    *state.pairing_pin.lock().expect("pin") = Some(PairingPin {
        pin: "424242".into(),
        expires_at_unix: u64::MAX,
    });
    let response = app(state.clone())
        .oneshot(lan_peer(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"424242","deviceName":"Phone","deviceKind":"phone"}"#,
                ))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let json: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    json["token"].as_str().expect("token").to_string()
}

fn bearer(uri: &str, token: &str) -> Request<Body> {
    lan_peer(
        Request::builder()
            .uri(uri)
            .header("authorization", format!("Bearer {token}"))
            .body(Body::empty())
            .unwrap(),
    )
}

#[tokio::test]
async fn movie_watch_providers_requires_bearer_on_lan() {
    let (state, _) = lan_state_with_tmdb().await;
    seed_movie(&state, "movie-heat", Some(TMDB_MOVIE_ID)).await;
    let response = app(state)
        .oneshot(lan_peer(
            Request::builder()
                .uri("/api/movies/movie-heat/watch-providers")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn show_watch_providers_unknown_id_returns_404() {
    let (state, _) = lan_state_with_tmdb().await;
    let token = pair_token(&state).await;
    let response = app(state)
        .oneshot(bearer("/api/shows/missing-show/watch-providers", &token))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn movie_without_tmdb_id_returns_empty_providers() {
    let (state, controls) = lan_state_with_tmdb().await;
    let hits = &controls.watch_hits;
    seed_movie(&state, "movie-local", None).await;
    let token = pair_token(&state).await;
    let response = app(state)
        .oneshot(bearer("/api/movies/movie-local/watch-providers", &token))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["region"], "GR");
    assert_eq!(body["providers"].as_array().unwrap().len(), 0);
    assert_eq!(hits.load(Ordering::SeqCst), 0);
}

#[tokio::test]
async fn movie_watch_providers_default_region_gr_and_omits_rent_and_buy() {
    let (state, controls) = lan_state_with_tmdb().await;
    let hits = &controls.watch_hits;
    seed_movie(&state, "movie-heat", Some(TMDB_MOVIE_ID)).await;
    let token = pair_token(&state).await;
    let response = app(state.clone())
        .oneshot(bearer("/api/movies/movie-heat/watch-providers", &token))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["region"], "GR");
    assert_eq!(
        body["tmdbWatchUrl"],
        "https://www.themoviedb.org/movie/949-watch?locale=GR"
    );
    let providers = body["providers"].as_array().expect("providers");
    assert_eq!(providers.len(), 1);
    assert_eq!(providers[0]["name"], "Netflix");
    assert_eq!(providers[0]["monetization"], "flatrate");
    let logo_id = format!("watch-provider:{}", providers[0]["providerId"]);
    assert_eq!(
        providers[0]["logoUrl"],
        format!("/images/{}", encode_path_segment(&logo_id))
    );
    assert!(body["fetchedAt"].is_string());
    assert_eq!(hits.load(Ordering::SeqCst), 1);

    let cached = app(state)
        .oneshot(bearer("/api/movies/movie-heat/watch-providers", &token))
        .await
        .unwrap();
    assert_eq!(cached.status(), StatusCode::OK);
    assert_eq!(hits.load(Ordering::SeqCst), 1, "second request uses cache");
}

#[tokio::test]
async fn movie_watch_providers_missing_tmdb_region_returns_empty_and_caches() {
    let (state, controls) = lan_state_with_tmdb().await;
    seed_movie(&state, "movie-heat", Some(TMDB_MOVIE_ID)).await;
    let token = pair_token(&state).await;
    let de_uri = "/api/movies/movie-heat/watch-providers?region=DE";
    let first = app(state.clone())
        .oneshot(bearer(de_uri, &token))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&first.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["region"], "DE");
    assert_eq!(body["providers"].as_array().unwrap().len(), 0);
    assert!(body["fetchedAt"].is_string());
    assert_eq!(controls.watch_hits.load(Ordering::SeqCst), 1);
    let cached_row =
        get_watch_provider_cache(&state.pool, "movie-heat", WatchCatalogKind::Movie, "DE")
            .await
            .expect("cache query")
            .expect("DE row must be cached");
    assert_eq!(cached_row.providers.len(), 0);
    let second = app(state.clone())
        .oneshot(bearer(de_uri, &token))
        .await
        .unwrap();
    assert_eq!(second.status(), StatusCode::OK);
    assert_eq!(
        controls.watch_hits.load(Ordering::SeqCst),
        1,
        "cached empty DE must not call TMDB again"
    );
}

#[tokio::test]
async fn movie_watch_providers_serves_stale_cache_when_tmdb_fails() {
    let (mut state, controls) = lan_state_with_tmdb().await;
    seed_movie(&state, "movie-heat", Some(TMDB_MOVIE_ID)).await;
    let token = pair_token(&state).await;
    let gr_uri = "/api/movies/movie-heat/watch-providers?region=GR";
    let first = app(state.clone())
        .oneshot(bearer(gr_uri, &token))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    state.watch_provider_cache_ttl = Duration::ZERO;
    controls.fail_watch_requests.store(true, Ordering::SeqCst);
    let second = app(state).oneshot(bearer(gr_uri, &token)).await.unwrap();
    assert_eq!(second.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&second.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["providers"][0]["name"], "Netflix");
    assert_eq!(controls.watch_hits.load(Ordering::SeqCst), 2);
}

#[tokio::test]
async fn invalid_region_query_returns_400() {
    let (state, controls) = lan_state_with_tmdb().await;
    seed_movie(&state, "movie-heat", Some(TMDB_MOVIE_ID)).await;
    let token = pair_token(&state).await;
    for uri in [
        "/api/movies/movie-heat/watch-providers?region=ZZZ",
        "/api/movies/movie-heat/watch-providers?region=G",
        "/api/movies/movie-heat/watch-providers?region=1",
    ] {
        let response = app(state.clone())
            .oneshot(bearer(uri, &token))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{uri}");
    }
    assert_eq!(controls.watch_hits.load(Ordering::SeqCst), 0);
}

#[tokio::test]
async fn same_region_second_request_uses_cache_without_tmdb() {
    let (state, controls) = lan_state_with_tmdb().await;
    seed_movie(&state, "movie-heat", Some(TMDB_MOVIE_ID)).await;
    let token = pair_token(&state).await;
    let us_uri = "/api/movies/movie-heat/watch-providers?region=US";
    let first = app(state.clone())
        .oneshot(bearer(us_uri, &token))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    let second = app(state).oneshot(bearer(us_uri, &token)).await.unwrap();
    assert_eq!(second.status(), StatusCode::OK);
    assert_eq!(controls.watch_hits.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn zero_ttl_refetches_from_tmdb_on_second_request() {
    let (mut state, controls) = lan_state_with_tmdb().await;
    state.watch_provider_cache_ttl = Duration::ZERO;
    seed_movie(&state, "movie-heat", Some(TMDB_MOVIE_ID)).await;
    let token = pair_token(&state).await;
    let gr_uri = "/api/movies/movie-heat/watch-providers";
    app(state.clone())
        .oneshot(bearer(gr_uri, &token))
        .await
        .unwrap();
    app(state).oneshot(bearer(gr_uri, &token)).await.unwrap();
    assert_eq!(controls.watch_hits.load(Ordering::SeqCst), 2);
}

#[tokio::test]
async fn failed_logo_download_retries_on_cache_hit() {
    let (state, controls) = lan_state_with_tmdb().await;
    controls.fail_first_logo.store(true, Ordering::SeqCst);
    seed_movie(&state, "movie-heat", Some(TMDB_MOVIE_ID)).await;
    let token = pair_token(&state).await;
    let uri = "/api/movies/movie-heat/watch-providers?region=GR";
    let first = app(state.clone())
        .oneshot(bearer(uri, &token))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    let first_body: serde_json::Value =
        serde_json::from_slice(&first.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert!(first_body["providers"][0]["logoUrl"].is_null());
    let second = app(state).oneshot(bearer(uri, &token)).await.unwrap();
    let second_body: serde_json::Value =
        serde_json::from_slice(&second.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let logo_id = format!(
        "watch-provider:{}",
        first_body["providers"][0]["providerId"]
    );
    assert_eq!(
        second_body["providers"][0]["logoUrl"],
        format!("/images/{}", encode_path_segment(&logo_id))
    );
    assert_eq!(controls.watch_hits.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn show_watch_providers_returns_camel_case_payload() {
    let (state, _) = lan_state_with_tmdb().await;
    seed_show(&state, "show-bear", Some(TMDB_SHOW_ID)).await;
    let token = pair_token(&state).await;
    let response = app(state)
        .oneshot(bearer("/api/shows/show-bear/watch-providers", &token))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["providers"][0]["providerId"], 119);
    assert_eq!(body["providers"][0]["displayPriority"], 3);
}

#[tokio::test]
async fn loopback_movie_watch_providers_without_bearer_is_allowed() {
    let (mut state, _) = lan_state_with_tmdb().await;
    state.lan_enabled = false;
    seed_movie(&state, "movie-heat", Some(TMDB_MOVIE_ID)).await;
    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/movies/movie-heat/watch-providers")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
}
