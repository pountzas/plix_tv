#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::panic,
    clippy::items_after_statements
)]
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::extract::{Path, Request, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use http_body_util::BodyExt;
use media_core::{stable_movie_id, LibraryKind};
use media_db::{get_movie, insert_library, LibraryRecord};
use media_server::{app, AppState, TmdbClient};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tokio::net::TcpListener;
use tower::ServiceExt;

mod common;
use common::local;

const TMDB_MOVIE_ID: i32 = 949;
const FAKE_JPEG: &[u8] = b"\xff\xd8fake";

#[derive(Clone)]
struct FakeState {
    pegi_hits: Arc<AtomicUsize>,
    empty_pegi_on_first_hit: Arc<AtomicUsize>,
}

async fn search_movie(request: Request) -> Response {
    let path = request.uri().to_string();
    if !path.contains("Heat") {
        return (
            StatusCode::OK,
            [(header::CONTENT_TYPE, "application/json")],
            Body::from(r#"{"results":[]}"#),
        )
            .into_response();
    }
    let body = format!(
        r#"{{"results":[{{"id":{TMDB_MOVIE_ID},"title":"Heat","release_date":"1995-12-15","poster_path":"/poster.jpg"}}]}}"#
    );
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/json")],
        Body::from(body),
    )
        .into_response()
}

async fn movie_release_dates(State(state): State<FakeState>, Path(_id): Path<i32>) -> Response {
    state.pegi_hits.fetch_add(1, Ordering::SeqCst);
    let empty_first = state.empty_pegi_on_first_hit.fetch_add(1, Ordering::SeqCst) == 0;
    let body = if empty_first {
        r#"{"results":[]}"#
    } else {
        r#"{"results":[{"iso_3166_1":"US","release_dates":[{"certification":"PG-13"}]}]}"#
    };
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/json")],
        Body::from(body),
    )
        .into_response()
}

async fn poster() -> Response {
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "image/jpeg")],
        Body::from(FAKE_JPEG),
    )
        .into_response()
}

async fn spawn_tmdb_pegi_fake(empty_pegi_on_first_hit: bool) -> (TmdbClient, Arc<AtomicUsize>) {
    let pegi_hits = Arc::new(AtomicUsize::new(0));
    let state = FakeState {
        pegi_hits: pegi_hits.clone(),
        empty_pegi_on_first_hit: Arc::new(AtomicUsize::new(usize::from(!empty_pegi_on_first_hit))),
    };
    let app = Router::new()
        .route("/search/movie", get(search_movie))
        .route("/movie/{id}/release_dates", get(movie_release_dates))
        .route("/poster.jpg", get(poster))
        .with_state(state);
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("addr");
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let base = format!("http://{addr}");
    let client = TmdbClient::with_bases(&base, &base, Some("test-key".into()));
    (client, pegi_hits)
}

async fn migrated_pool(db_path: &std::path::Path) -> SqlitePool {
    let pool = SqlitePool::connect_with(
        SqliteConnectOptions::new()
            .filename(db_path)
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

#[tokio::test]
async fn rescan_skips_tmdb_pegi_when_title_already_rated() {
    let dir = tempfile::tempdir().expect("tempdir");
    let movies = dir.path().join("Movies");
    std::fs::create_dir_all(&movies).expect("movies dir");
    std::fs::write(movies.join("Heat (1995).mkv"), b"heat").expect("heat file");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);

    let pool = migrated_pool(&db_path).await;
    let (tmdb, pegi_hits) = spawn_tmdb_pegi_fake(false).await;
    let library_id = "lib-pegi-skip";
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: movies.to_string_lossy().into_owned(),
            hidden: false,
        },
    )
    .await
    .expect("library");

    let mut state = AppState::new(pool);
    let heat_id = stable_movie_id(library_id, "Heat", Some(1995));
    state.posters.insert(heat_id.clone(), FAKE_JPEG.to_vec());
    let tmdb = Arc::new(tmdb);
    state.artwork = tmdb.clone();
    state.tmdb = tmdb;

    for _ in 0..2 {
        let scan = app(state.clone())
            .oneshot(local(
                Request::builder()
                    .method("POST")
                    .uri(format!("/api/libraries/{library_id}/scan"))
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .unwrap();
        assert_eq!(scan.status(), StatusCode::OK);
        let _ = scan.into_body().collect().await;
        for _ in 0..40 {
            let row = get_movie(&state.pool, &heat_id).await.expect("get");
            if row.as_ref().and_then(|m| m.pegi_age).is_some() {
                break;
            }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
    }

    assert_eq!(
        pegi_hits.load(Ordering::SeqCst),
        1,
        "PEGI fetch should run only once for an unrated title"
    );
}

#[tokio::test]
async fn rescan_backfills_pegi_after_first_scan_missed_rating() {
    let dir = tempfile::tempdir().expect("tempdir");
    let movies = dir.path().join("Movies");
    std::fs::create_dir_all(&movies).expect("movies dir");
    std::fs::write(movies.join("Heat (1995).mkv"), b"heat").expect("heat file");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);

    let pool = migrated_pool(&db_path).await;
    let (tmdb, pegi_hits) = spawn_tmdb_pegi_fake(true).await;
    let library_id = "lib-pegi-backfill";
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: movies.to_string_lossy().into_owned(),
            hidden: false,
        },
    )
    .await
    .expect("library");

    let mut state = AppState::new(pool);
    let heat_id = stable_movie_id(library_id, "Heat", Some(1995));
    state.posters.insert(heat_id.clone(), FAKE_JPEG.to_vec());
    let tmdb = Arc::new(tmdb);
    state.artwork = tmdb.clone();
    state.tmdb = tmdb;

    let scan = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(scan.status(), StatusCode::OK);
    let _ = scan.into_body().collect().await;

    for _ in 0..40 {
        let row = get_movie(&state.pool, &heat_id).await.expect("get");
        if row.as_ref().and_then(|m| m.tmdb_id) == Some(TMDB_MOVIE_ID) {
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }

    let row = get_movie(&state.pool, &heat_id)
        .await
        .expect("get")
        .expect("movie");
    assert!(row.pegi_age.is_none());

    let scan2 = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(scan2.status(), StatusCode::OK);
    let _ = scan2.into_body().collect().await;

    let mut pegi = None;
    for _ in 0..40 {
        let row = get_movie(&state.pool, &heat_id).await.expect("get");
        pegi = row.and_then(|m| m.pegi_age);
        if pegi == Some(12) {
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    assert_eq!(pegi, Some(12));
    assert_eq!(pegi_hits.load(Ordering::SeqCst), 2);
}
