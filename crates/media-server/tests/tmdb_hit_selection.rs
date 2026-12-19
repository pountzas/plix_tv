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
//! Selection rules for TMDB search hits (ids vs posters).

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use axum::body::Body;
use axum::extract::{Request, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use media_server::{ArtworkLookup, TmdbClient};
use tokio::net::TcpListener;

#[derive(Clone)]
struct FakeState {
    poster_hits: Arc<AtomicUsize>,
}

async fn search_year_match_without_poster(
    State(_state): State<FakeState>,
    _request: Request,
) -> Response {
    let body = r#"{"results":[
        {"id":111,"title":"Heat","release_date":"1995-06-01","poster_path":null},
        {"id":222,"title":"Heat","release_date":"1994-01-01","poster_path":"/poster.jpg"}
    ]}"#;
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/json")],
        Body::from(body),
    )
        .into_response()
}

async fn search_top_hit_without_poster(
    State(_state): State<FakeState>,
    _request: Request,
) -> Response {
    let body = r#"{"results":[
        {"id":333,"title":"Plain","release_date":"2000-01-01","poster_path":null},
        {"id":444,"title":"Plain alt","release_date":"2001-01-01","poster_path":"/poster.jpg"}
    ]}"#;
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/json")],
        Body::from(body),
    )
        .into_response()
}

async fn poster(State(state): State<FakeState>, _request: Request) -> Response {
    state.poster_hits.fetch_add(1, Ordering::SeqCst);
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "image/jpeg")],
        Body::from(b"\xff\xd8fake".to_vec()),
    )
        .into_response()
}

async fn spawn_year_match_case() -> (TmdbClient, Arc<AtomicUsize>) {
    let state = FakeState {
        poster_hits: Arc::new(AtomicUsize::new(0)),
    };
    let poster_hits = state.poster_hits.clone();
    let app = Router::new()
        .route("/search/movie", get(search_year_match_without_poster))
        .route("/poster.jpg", get(poster))
        .with_state(state);
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("addr");
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let base = format!("http://{addr}");
    let client = TmdbClient::with_bases(&base, &base, Some("test-key".into()));
    (client, poster_hits)
}

async fn spawn_top_hit_case() -> (TmdbClient, Arc<AtomicUsize>) {
    let state = FakeState {
        poster_hits: Arc::new(AtomicUsize::new(0)),
    };
    let poster_hits = state.poster_hits.clone();
    let app = Router::new()
        .route("/search/movie", get(search_top_hit_without_poster))
        .route("/poster.jpg", get(poster))
        .with_state(state);
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("addr");
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let base = format!("http://{addr}");
    let client = TmdbClient::with_bases(&base, &base, Some("test-key".into()));
    (client, poster_hits)
}

#[tokio::test]
async fn lookup_uses_year_matched_id_even_when_that_hit_has_no_poster() {
    let (client, poster_hits) = spawn_year_match_case().await;
    let lookup = client.fetch_movie_lookup("Heat", Some(1995), true).await;
    assert_eq!(
        lookup,
        ArtworkLookup {
            poster_bytes: Some(b"\xff\xd8fake".to_vec()),
            tmdb_id: Some(111),
        }
    );
    assert_eq!(poster_hits.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn lookup_uses_first_result_id_when_no_year_match() {
    let (client, poster_hits) = spawn_top_hit_case().await;
    let lookup = client.fetch_movie_lookup("Plain", None, true).await;
    assert_eq!(
        lookup,
        ArtworkLookup {
            poster_bytes: Some(b"\xff\xd8fake".to_vec()),
            tmdb_id: Some(333),
        }
    );
    assert_eq!(poster_hits.load(Ordering::SeqCst), 1);
}
