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
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use axum::body::Body;
use axum::extract::{Request, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use http_body_util::BodyExt;
use media_core::{LibraryKind, PairingPin};
use media_db::{insert_library, upsert_movie, LibraryRecord, MovieRecord};
use media_server::{app, AppState, TmdbClient};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tokio::net::TcpListener;
use tower::ServiceExt;

mod common;
use common::lan_peer;

const TMDB_MOVIE_ID: i32 = 949;

#[derive(Clone)]
struct LinkFake {
    body: Arc<String>,
    hits: Arc<AtomicUsize>,
}

async fn watch_movie(State(state): State<LinkFake>, request: Request) -> Response {
    state.hits.fetch_add(1, Ordering::SeqCst);
    assert_eq!(
        request
            .headers()
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok()),
        Some("Bearer test-tmdb-token")
    );
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/json")],
        Body::from((*state.body).clone()),
    )
        .into_response()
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

async fn lan_state_for_link(link: &str) -> AppState {
    let body = format!(
        r#"{{"id":949,"results":{{"GR":{{"link":{},"flatrate":[]}}}}}}"#,
        serde_json::to_string(link).expect("link json")
    );
    let hits = Arc::new(AtomicUsize::new(0));
    let fake = LinkFake {
        body: Arc::new(body),
        hits,
    };
    let app = Router::new()
        .route("/movie/{id}/watch/providers", get(watch_movie))
        .with_state(fake);
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("addr");
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let base = format!("http://{addr}");
    let tmdb = TmdbClient::with_bases(&base, &base, Some("test-tmdb-token".into()));
    let mut state = AppState::new(migrated_pool().await);
    state.lan_enabled = true;
    state.tmdb = Arc::new(tmdb);
    state.artwork = state.tmdb.clone();
    state
}

async fn seed_movie(state: &AppState, movie_id: &str) {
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
            tmdb_id: Some(TMDB_MOVIE_ID),
            pegi_age: None,
        },
    )
    .await
    .expect("movie");
}

async fn pair_token(state: &AppState) -> String {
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

async fn watch_provider_json(state: &AppState, token: &str) -> serde_json::Value {
    let response = app(state.clone())
        .oneshot(bearer(
            "/api/movies/movie-heat/watch-providers?region=GR",
            token,
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap()
}

#[tokio::test]
async fn movie_watch_providers_reject_unsafe_links() {
    let rejected = [
        "javascript:alert(1)//justwatch.com",
        "http://www.themoviedb.org/movie/1-watch",
        "http://www.justwatch.com/gr/movie/heat",
        "https://evil.example/?justwatch.com",
        "https://evil-justwatch.com.attacker.io/movie/heat",
        "https://example/watch",
    ];
    for link in rejected {
        let state = lan_state_for_link(link).await;
        seed_movie(&state, "movie-heat").await;
        let token = pair_token(&state).await;
        let body = watch_provider_json(&state, &token).await;
        assert!(body["tmdbWatchUrl"].is_null(), "reject tmdb url for {link}");
        assert!(
            body["justwatchUrl"].is_null(),
            "reject justwatch for {link}"
        );
    }
}

#[tokio::test]
async fn movie_watch_providers_keep_trusted_https_links() {
    let tmdb = "https://www.themoviedb.org/movie/949-watch?locale=GR";
    let state = lan_state_for_link(tmdb).await;
    seed_movie(&state, "movie-heat").await;
    let token = pair_token(&state).await;
    let body = watch_provider_json(&state, &token).await;
    assert_eq!(body["tmdbWatchUrl"], tmdb);
    assert!(body["justwatchUrl"].is_null());

    let justwatch = "https://www.justwatch.com/gr/movie/heat";
    let state = lan_state_for_link(justwatch).await;
    seed_movie(&state, "movie-heat").await;
    let token = pair_token(&state).await;
    let body = watch_provider_json(&state, &token).await;
    assert_eq!(body["justwatchUrl"], justwatch);
    assert!(body["tmdbWatchUrl"].is_null());
}
