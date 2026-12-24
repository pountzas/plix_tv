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
use media_core::LibraryKind;
use media_db::{insert_library, upsert_movie, LibraryRecord, MovieRecord};
use media_server::{app, AppState, ServerConfig};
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

#[tokio::test]
async fn health_ok() {
    let state = test_state().await;
    let app = app(state);

    let response = app
        .oneshot(
            Request::builder()
                .uri("/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let json: serde_json::Value = serde_json::from_slice(&body).expect("health json");
    assert_eq!(json["status"], "ok");
    assert_eq!(json["version"], env!("CARGO_PKG_VERSION"));
    assert_eq!(json["lan"], false);
}

#[tokio::test]
async fn create_then_list_libraries_movies_kind() {
    let state = test_state().await;
    let mut app = app(state).into_service();

    let create = local(
        Request::builder()
            .method("POST")
            .uri("/api/libraries")
            .header("content-type", "application/json")
            .body(Body::from(
                r#"{"name":"Films","kind":"movies","path":"/media/movies"}"#,
            ))
            .unwrap(),
    );

    let create_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(create)
        .await
        .unwrap();
    assert_eq!(create_response.status(), StatusCode::OK);
    let created: serde_json::Value = serde_json::from_slice(
        &create_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("create json");
    assert_eq!(created["name"], "Films");
    assert_eq!(created["kind"], "movies");
    assert_eq!(created["path"], "/media/movies");
    assert!(created["id"].as_str().is_some_and(|id| !id.is_empty()));

    let list = local(
        Request::builder()
            .uri("/api/libraries")
            .body(Body::empty())
            .unwrap(),
    );
    let list_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(list)
        .await
        .unwrap();
    assert_eq!(list_response.status(), StatusCode::OK);
    let listed: serde_json::Value = serde_json::from_slice(
        &list_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("list json");
    let arr = listed.as_array().expect("array");
    assert_eq!(arr.len(), 1);
    assert_eq!(arr[0]["kind"], "movies");
    assert_eq!(arr[0]["name"], "Films");
    assert_eq!(arr[0]["id"], created["id"]);
}

#[tokio::test]
async fn list_movies_after_insert() {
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
            id: "movie-heat".to_string(),
            library_id: "lib-1".to_string(),
            title: "Heat".to_string(),
            year: Some(1995),
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("upsert movie");

    let app = app(state);
    let response = app
        .oneshot(local(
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
    assert_eq!(arr.len(), 1);
    assert_eq!(arr[0]["id"], "movie-heat");
    assert_eq!(arr[0]["title"], "Heat");
    assert_eq!(arr[0]["year"], 1995);
    assert_eq!(arr[0]["libraryId"], "lib-1");
}

#[test]
fn loopback_when_lan_disabled() {
    let cfg = ServerConfig::test_loopback(32400);
    assert_eq!(cfg.listen_addr().to_string(), "127.0.0.1:32400");
}

#[test]
fn lan_enabled_listens_on_chosen_host() {
    let cfg = ServerConfig::test_lan("192.168.1.8", 32400);
    assert_eq!(cfg.listen_addr().to_string(), "192.168.1.8:32400");
}
