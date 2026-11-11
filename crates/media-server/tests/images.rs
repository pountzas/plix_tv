use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::LibraryKind;
use media_db::{insert_library, upsert_movie, LibraryRecord, MovieRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

const FAKE_JPEG: &[u8] = b"\xff\xd8fake";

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

#[tokio::test]
async fn get_image_returns_stored_jpeg_bytes() {
    let state = test_state().await;
    state
        .posters
        .insert("movie-heat", FAKE_JPEG.to_vec());

    let response = app(state)
        .oneshot(
            Request::builder()
                .uri("/images/movie-heat")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(
        response
            .headers()
            .get("content-type")
            .and_then(|value| value.to_str().ok()),
        Some("image/jpeg")
    );
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], FAKE_JPEG);
}

#[tokio::test]
async fn get_image_missing_id_is_not_found() {
    let state = test_state().await;
    let response = app(state)
        .oneshot(
            Request::builder()
                .uri("/images/missing")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn movie_list_poster_url_follows_in_memory_store() {
    let state = test_state().await;
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-1".to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: r"C:\Media\Movies".to_string(),
        },
    )
    .await
    .expect("insert library");
    upsert_movie(
        &state.pool,
        &MovieRecord {
            id: "movie:lib:Heat:1995".to_string(),
            library_id: "lib-1".to_string(),
            title: "Heat".to_string(),
            year: Some(1995),
        },
    )
    .await
    .expect("upsert movie");
    upsert_movie(
        &state.pool,
        &MovieRecord {
            id: "movie-plain".to_string(),
            library_id: "lib-1".to_string(),
            title: "Plain".to_string(),
            year: None,
        },
    )
    .await
    .expect("upsert movie");
    state
        .posters
        .insert("movie:lib:Heat:1995", FAKE_JPEG.to_vec());

    let response = app(state)
        .oneshot(
            Request::builder()
                .uri("/api/movies")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let listed: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("movies json");
    let arr = listed.as_array().expect("array");
    let heat = arr
        .iter()
        .find(|movie| movie["id"] == "movie:lib:Heat:1995")
        .expect("heat");
    let plain = arr
        .iter()
        .find(|movie| movie["id"] == "movie-plain")
        .expect("plain");
    assert_eq!(heat["posterUrl"], "/images/movie%3Alib%3AHeat%3A1995");
    assert!(plain["posterUrl"].is_null());
}

#[tokio::test]
async fn get_image_without_bearer_is_unauthorized_when_lan_enabled() {
    let mut state = test_state().await;
    state.lan_enabled = true;
    state.posters.insert("movie-heat", FAKE_JPEG.to_vec());

    let response = app(state)
        .oneshot(
            Request::builder()
                .uri("/images/movie-heat")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}
