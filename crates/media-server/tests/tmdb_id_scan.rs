use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::extract::{Request, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use http_body_util::BodyExt;
use media_core::{encode_path_segment, stable_movie_id, FakeMetadataProvider, LibraryKind};
use media_db::{get_movie, insert_library, LibraryRecord};
use media_server::{app, AppState, ProviderArtwork, TmdbClient};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tokio::net::TcpListener;
use tower::ServiceExt;

mod common;
use common::local;

const FAKE_JPEG: &[u8] = b"\xff\xd8fake";
const TMDB_MOVIE_ID: i32 = 949;

#[derive(Clone)]
struct FakeState;

async fn search_movie(State(_state): State<FakeState>, request: Request) -> Response {
    let path = request.uri().to_string();
    if path.contains("query=Heat") {
        let body = format!(
            r#"{{"results":[{{"id":{TMDB_MOVIE_ID},"title":"Heat","release_date":"1995-12-15","poster_path":"/poster.jpg"}}]}}"#
        );
        (
            StatusCode::OK,
            [(header::CONTENT_TYPE, "application/json")],
            Body::from(body),
        )
            .into_response()
    } else {
        (
            StatusCode::OK,
            [(header::CONTENT_TYPE, "application/json")],
            Body::from(r#"{"results":[]}"#),
        )
            .into_response()
    }
}

async fn poster() -> Response {
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "image/jpeg")],
        Body::from(FAKE_JPEG),
    )
        .into_response()
}

async fn spawn_tmdb_fake() -> TmdbClient {
    let state = FakeState;
    let app = Router::new()
        .route("/search/movie", get(search_movie))
        .route("/poster.jpg", get(poster))
        .with_state(state);
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("addr");
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let base = format!("http://{addr}");
    TmdbClient::with_bases(&base, &base, Some("test-key".into()))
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
async fn scan_stores_tmdb_id_when_poster_is_already_cached() {
    let dir = tempfile::tempdir().expect("tempdir");
    let movies = dir.path().join("Movies");
    std::fs::create_dir_all(&movies).expect("movies dir");
    std::fs::write(movies.join("Heat (1995).mkv"), b"heat").expect("heat file");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);

    let pool = migrated_pool(&db_path).await;
    let tmdb = spawn_tmdb_fake().await;

    let library_id = "lib-tmdb";
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: movies.to_string_lossy().into_owned(),
        },
    )
    .await
    .expect("library");

    let mut state = AppState::new(pool);
    let heat_id = stable_movie_id(library_id, "Heat", Some(1995));
    state.posters.insert(heat_id.clone(), FAKE_JPEG.to_vec());
    state.artwork = Arc::new(tmdb);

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

    let mut got_id = None;
    for _ in 0..40 {
        let row = get_movie(&state.pool, &heat_id).await.expect("get");
        if row.as_ref().and_then(|m| m.tmdb_id) == Some(TMDB_MOVIE_ID) {
            got_id = row;
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    let movie = got_id.expect("tmdb id was not stored within 2s");
    assert_eq!(movie.tmdb_id, Some(TMDB_MOVIE_ID));
    assert!(state.posters.contains(&heat_id));
}

#[tokio::test]
async fn scan_stores_tmdb_id_from_provider_artwork_on_first_scan() {
    let dir = tempfile::tempdir().expect("tempdir");
    let movies = dir.path().join("Movies");
    std::fs::create_dir_all(&movies).expect("movies dir");
    std::fs::write(movies.join("Heat (1995).mkv"), b"heat").expect("heat file");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);

    let pool = migrated_pool(&db_path).await;

    let library_id = "lib-provider";
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: movies.to_string_lossy().into_owned(),
        },
    )
    .await
    .expect("library");

    fn heat_poster(url: &str) -> Result<Vec<u8>, media_core::MetadataError> {
        if url == "http://example/heat.jpg" {
            Ok(FAKE_JPEG.to_vec())
        } else {
            Err(media_core::MetadataError::LookupFailed("missing".into()))
        }
    }

    let mut state = AppState::new(pool);
    state.artwork = Arc::new(ProviderArtwork {
        provider: FakeMetadataProvider {
            title: "Heat".into(),
            poster_url: "http://example/heat.jpg".into(),
        },
        download: heat_poster,
    });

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

    let heat_id = stable_movie_id(library_id, "Heat", Some(1995));
    let poster_url = format!("/images/{}", encode_path_segment(&heat_id));
    let mut saw_poster = false;
    for _ in 0..40 {
        let listed = app(state.clone())
            .oneshot(local(
                Request::builder()
                    .uri("/api/movies")
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .unwrap();
        let movies_json: serde_json::Value =
            serde_json::from_slice(&listed.into_body().collect().await.unwrap().to_bytes())
                .expect("json");
        let heat = movies_json
            .as_array()
            .expect("array")
            .iter()
            .find(|m| m["id"] == heat_id)
            .expect("heat");
        if heat["posterUrl"] == poster_url {
            saw_poster = true;
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    assert!(saw_poster);
    let row = get_movie(&state.pool, &heat_id).await.expect("get");
    assert_eq!(row.expect("row").tmdb_id, None);
}
