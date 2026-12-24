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
use std::fmt::Write;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{parse_music_file_name, LibraryKind};
use media_db::{insert_library, upsert_parsed_track, LibraryRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

mod common;
use common::local;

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

fn fixture_path() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/tiny.bin")
}

#[tokio::test]
async fn stream_range_first_five_bytes() {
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

    let path = fixture_path();
    assert!(path.is_file(), "fixture missing: {}", path.display());
    let path_str = path.to_str().expect("utf8 path");

    sqlx::query(
        "INSERT INTO media_files (id, library_id, path, movie_id, episode_id) VALUES (?, ?, ?, NULL, NULL)",
    )
    .bind("file1")
    .bind("lib-1")
    .bind(path_str)
    .execute(&state.pool)
    .await
    .expect("insert media_files");

    let app = app(state);
    let response = app
        .oneshot(local(
            Request::builder()
                .uri("/stream/file1")
                .header("range", "bytes=0-4")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::PARTIAL_CONTENT);
    let content_range = response
        .headers()
        .get("content-range")
        .expect("content-range")
        .to_str()
        .expect("content-range utf8");
    assert_eq!(content_range, "bytes 0-4/26");
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], b"abcde");
}

fn encode_path_segment(id: &str) -> String {
    let mut out = String::new();
    for byte in id.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            _ => {
                let _ = write!(out, "%{byte:02X}");
            }
        }
    }
    out
}

#[tokio::test]
async fn stream_range_resolves_track_id() {
    let state = test_state().await;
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
    let path = fixture_path();
    let path_str = path.to_str().expect("utf8 path");
    let file_name = "01 - Radiohead - Airbag.mp3";
    let parsed = parse_music_file_name(file_name).expect("parse");
    upsert_parsed_track(&state.pool, "lib-music", path_str, &parsed)
        .await
        .expect("upsert track");
    let track_id = format!("track:lib-music:{path_str}");

    let app = app(state);
    let response = app
        .oneshot(local(
            Request::builder()
                .uri(format!("/stream/{}", encode_path_segment(&track_id)))
                .header("range", "bytes=0-4")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::PARTIAL_CONTENT);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], b"abcde");
}
