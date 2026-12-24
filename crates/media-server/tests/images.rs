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
use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{
    encode_path_segment, stable_movie_id, FakeMetadataProvider, LibraryKind, MetadataError,
    MetadataProvider, PairingPin,
};
use media_db::{insert_library, upsert_movie, LibraryRecord, MovieRecord};
use media_server::{app, AppState, PosterCache, ProviderArtwork};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::{Service, ServiceExt};

mod common;
use common::{lan_peer, local};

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
    state.posters.insert("movie-heat", FAKE_JPEG.to_vec());

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/images/movie-heat")
                .body(Body::empty())
                .unwrap(),
        ))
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
        .oneshot(local(
            Request::builder()
                .uri("/images/missing")
                .body(Body::empty())
                .unwrap(),
        ))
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
            path: "/media/movies".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");
    upsert_movie(
        &state.pool,
        &MovieRecord {
            id: "movie:lib-1:Heat #2:1995".to_string(),
            library_id: "lib-1".to_string(),
            title: "Heat".to_string(),
            year: Some(1995),
            tmdb_id: None,
            pegi_age: None,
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
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("upsert movie");
    state
        .posters
        .insert("movie:lib-1:Heat #2:1995", FAKE_JPEG.to_vec());

    let mut server = app(state).into_service();
    let response = tower::ServiceExt::ready(&mut server)
        .await
        .unwrap()
        .call(local(
            Request::builder()
                .uri("/api/movies")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let listed: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("movies json");
    let arr = listed.as_array().expect("array");
    let heat = arr
        .iter()
        .find(|movie| movie["id"] == "movie:lib-1:Heat #2:1995")
        .expect("heat");
    let plain = arr
        .iter()
        .find(|movie| movie["id"] == "movie-plain")
        .expect("plain");
    let poster_url = heat["posterUrl"].as_str().expect("poster url");
    assert_eq!(poster_url, "/images/movie%3Alib-1%3AHeat%20%232%3A1995");

    let image = tower::ServiceExt::ready(&mut server)
        .await
        .unwrap()
        .call(local(
            Request::builder()
                .uri(poster_url)
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(image.status(), StatusCode::OK);
    let body = image.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], FAKE_JPEG);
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

#[tokio::test]
async fn get_image_with_bearer_on_lan_returns_jpeg() {
    let mut state = test_state().await;
    state.lan_enabled = true;
    state.posters.insert("movie-heat", FAKE_JPEG.to_vec());
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "654321".into(),
        expires_at_unix: u64::MAX,
    });
    let mut server = app(state).into_service();

    let pair = tower::ServiceExt::ready(&mut server)
        .await
        .unwrap()
        .call(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"654321","deviceName":"Pixel","deviceKind":"phone"}"#,
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(pair.status(), StatusCode::OK);
    let paired: serde_json::Value =
        serde_json::from_slice(&pair.into_body().collect().await.unwrap().to_bytes())
            .expect("pair json");
    let token = paired["token"].as_str().expect("token");

    let image = tower::ServiceExt::ready(&mut server)
        .await
        .unwrap()
        .call(lan_peer(
            Request::builder()
                .uri("/images/movie-heat")
                .header("authorization", format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(image.status(), StatusCode::OK);
    let body = image.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], FAKE_JPEG);
}

fn heat_poster(url: &str) -> Result<Vec<u8>, MetadataError> {
    if url == "http://example/heat.jpg" {
        Ok(FAKE_JPEG.to_vec())
    } else {
        Err(MetadataError::LookupFailed("missing poster".into()))
    }
}

struct FailingLookup;

impl MetadataProvider for FailingLookup {
    fn find_movie(
        &self,
        _title: &str,
        _year: Option<u16>,
    ) -> Result<Option<media_core::MetadataMatch>, MetadataError> {
        Err(MetadataError::LookupFailed("tmdb down".into()))
    }
}

fn no_poster(_url: &str) -> Result<Vec<u8>, MetadataError> {
    Err(MetadataError::LookupFailed("no download".into()))
}

#[tokio::test]
async fn scan_with_fake_provider_persists_poster_across_cache_rebuild() {
    let dir = tempfile::tempdir().expect("tempdir");
    let movies = dir.path().join("Movies");
    std::fs::create_dir_all(&movies).expect("movies dir");
    std::fs::write(movies.join("Heat (1995).mkv"), b"heat").expect("heat file");
    std::fs::write(movies.join("Plain (2001).mkv"), b"plain").expect("plain file");
    let poster_dir = dir.path().join("posters");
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
    state.posters = PosterCache::open(&poster_dir);
    state.artwork = Arc::new(ProviderArtwork {
        provider: FakeMetadataProvider {
            title: "Heat".into(),
            poster_url: "http://example/heat.jpg".into(),
        },
        download: heat_poster,
    });

    let library_id = "lib-posters";
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: movies.to_string_lossy().into_owned(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");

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
    let plain_id = stable_movie_id(library_id, "Plain", Some(2001));
    let poster_url = format!("/images/{}", encode_path_segment(&heat_id));
    let mut live = app(state.clone()).into_service();
    let mut saw_poster = false;
    for _ in 0..40 {
        let listed = tower::ServiceExt::ready(&mut live)
            .await
            .unwrap()
            .call(local(
                Request::builder()
                    .uri("/api/movies")
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .unwrap();
        assert_eq!(listed.status(), StatusCode::OK);
        let movies_json: serde_json::Value =
            serde_json::from_slice(&listed.into_body().collect().await.unwrap().to_bytes())
                .expect("movies json");
        let heat = movies_json
            .as_array()
            .expect("array")
            .iter()
            .find(|movie| movie["id"] == heat_id)
            .expect("heat");
        if heat["posterUrl"] == poster_url {
            let plain = movies_json
                .as_array()
                .expect("array")
                .iter()
                .find(|movie| movie["id"] == plain_id)
                .expect("plain");
            assert!(plain["posterUrl"].is_null());
            saw_poster = true;
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    assert!(saw_poster, "poster did not appear within 2s");

    let mut rebuilt = AppState::new(state.pool.clone());
    rebuilt.posters = PosterCache::open(&poster_dir);
    let mut server = app(rebuilt).into_service();

    let image = tower::ServiceExt::ready(&mut server)
        .await
        .unwrap()
        .call(local(
            Request::builder()
                .uri(&poster_url)
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(image.status(), StatusCode::OK);
    let body = image.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], FAKE_JPEG);
}

#[tokio::test]
async fn scan_keeps_poster_null_when_lookup_fails() {
    let dir = tempfile::tempdir().expect("tempdir");
    let movies = dir.path().join("Movies");
    std::fs::create_dir_all(&movies).expect("movies dir");
    std::fs::write(movies.join("Heat (1995).mkv"), b"heat").expect("heat file");
    std::mem::forget(dir);

    let state = test_state().await;
    let mut state = state;
    state.artwork = Arc::new(ProviderArtwork {
        provider: FailingLookup,
        download: no_poster,
    });
    let library_id = "lib-fail";
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: movies.to_string_lossy().into_owned(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");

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

    let listed = app(state)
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
            .expect("movies json");
    let heat_id = stable_movie_id(library_id, "Heat", Some(1995));
    let heat = movies_json
        .as_array()
        .expect("array")
        .iter()
        .find(|movie| movie["id"] == heat_id)
        .expect("heat");
    assert!(heat["posterUrl"].is_null());
}
