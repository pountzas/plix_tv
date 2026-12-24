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
use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{parse_music_file_name, LibraryKind};
use media_db::{insert_library, scan_music_library, upsert_parsed_track, LibraryRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;

mod common;
use common::local;
use tower::ServiceExt;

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

async fn get_json<S>(app: &mut S, uri: &str) -> serde_json::Value
where
    S: Service<Request<Body>, Response = axum::response::Response> + Send,
    S::Error: std::fmt::Debug,
    S::Future: Send,
{
    let request = local(Request::builder().uri(uri).body(Body::empty()).unwrap());
    let response = ServiceExt::<Request<Body>>::ready(app)
        .await
        .unwrap()
        .call(request)
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).expect("json")
}

#[tokio::test]
async fn list_music_catalog_routes() {
    let state = test_state().await;
    let file_name = "01 - Radiohead - Airbag.mp3";
    let path = format!("/music/{file_name}");
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-music".to_string(),
            name: "Music".to_string(),
            kind: LibraryKind::Music,
            path: "/music".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");
    let parsed = parse_music_file_name(file_name).expect("parse");
    upsert_parsed_track(&state.pool, "lib-music", &path, &parsed)
        .await
        .expect("upsert");

    let mut app = app(state).into_service();

    let artists = get_json(&mut app, "/api/music/artists").await;
    let artists = artists.as_array().expect("artists");
    assert_eq!(artists.len(), 1);
    assert_eq!(artists[0]["name"], "Radiohead");
    let artist_id = artists[0]["id"].as_str().expect("artist id");

    let albums = get_json(&mut app, "/api/music/albums").await;
    let albums = albums.as_array().expect("albums");
    assert_eq!(albums.len(), 1);
    assert_eq!(albums[0]["artistId"], artist_id);
    assert_eq!(albums[0]["name"], "Unknown");
    let album_id = albums[0]["id"].as_str().expect("album id");

    let tracks = get_json(&mut app, "/api/music/tracks").await;
    let tracks = tracks.as_array().expect("tracks");
    assert_eq!(tracks.len(), 1);
    assert_eq!(tracks[0]["libraryId"], "lib-music");
    assert_eq!(tracks[0]["artistId"], artist_id);
    assert_eq!(tracks[0]["albumId"], album_id);
    assert_eq!(tracks[0]["title"], "Airbag");
    assert_eq!(tracks[0]["trackNumber"], 1);
    assert_eq!(tracks[0]["path"], path);
}

#[tokio::test]
async fn list_music_catalog_shows_album_and_unnumbered_tracks() {
    let state = test_state().await;
    let dir = tempfile::tempdir().expect("tempdir");
    let album_dir = dir.path().join("Radiohead").join("OK Computer");
    std::fs::create_dir_all(&album_dir).expect("album dir");
    std::fs::write(album_dir.join("01 - Radiohead - Airbag.mp3"), b"a").expect("numbered");
    std::fs::write(
        album_dir.join("Radiohead - Subterranean Homesick Alien.mp3"),
        b"b",
    )
    .expect("unnumbered");
    let library = LibraryRecord {
        id: "lib-music".to_string(),
        name: "Music".to_string(),
        kind: LibraryKind::Music,
        path: dir.path().display().to_string(),
        hidden: false,
    };
    insert_library(&state.pool, &library)
        .await
        .expect("insert library");
    let upserted = scan_music_library(&state.pool, &library)
        .await
        .expect("scan");
    assert_eq!(upserted, 2);

    let mut app = app(state).into_service();
    let albums = get_json(&mut app, "/api/music/albums").await;
    let albums = albums.as_array().expect("albums");
    assert_eq!(albums.len(), 1);
    assert_eq!(albums[0]["name"], "OK Computer");

    let tracks = get_json(&mut app, "/api/music/tracks").await;
    let tracks = tracks.as_array().expect("tracks");
    assert_eq!(tracks.len(), 2);
    let airbag = tracks
        .iter()
        .find(|track| track["title"] == "Airbag")
        .expect("airbag");
    assert_eq!(airbag["trackNumber"], 1);
    assert_eq!(airbag["albumId"], albums[0]["id"]);
    let alien = tracks
        .iter()
        .find(|track| track["title"] == "Subterranean Homesick Alien")
        .expect("unnumbered track");
    assert!(alien["trackNumber"].is_null());
    assert_eq!(alien["albumId"], albums[0]["id"]);
}
