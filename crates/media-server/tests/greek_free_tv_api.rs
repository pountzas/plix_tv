#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::panic,
    clippy::too_many_lines,
    clippy::items_after_statements
)]
use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::LibraryKind;
use media_db::{insert_library, LibraryRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

mod common;
use common::local;

const ALL_CHANNELS: &[&str] = &["mega", "open", "alpha", "star", "skai", "ant1", "ertflix"];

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

async fn json_body(response: axum::response::Response) -> serde_json::Value {
    serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap()
}

#[tokio::test]
async fn trusted_local_creates_greek_free_tv_library_without_path() {
    let state = test_state().await;
    let channels: Vec<&str> = ALL_CHANNELS.to_vec();
    let body = serde_json::json!({
        "name": "Δωρεάν ελληνική TV",
        "kind": "greekFreeTv",
        "enabledChannels": channels,
    });
    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/libraries")
                .header("content-type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let created = json_body(response).await;
    assert_eq!(created["kind"], "greekFreeTv");
    assert_eq!(created["path"], "");
    let enabled: Vec<String> = created["enabledChannels"]
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_str().unwrap().to_string())
        .collect();
    for id in ALL_CHANNELS {
        assert!(enabled.contains(&id.to_string()), "missing channel {id}");
    }
}

#[tokio::test]
async fn folder_library_still_requires_path() {
    let state = test_state().await;
    let response = app(state)
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/libraries")
                .header("content-type", "application/json")
                .body(Body::from(r#"{"name":"Films","kind":"movies","path":""}"#))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn greek_free_tv_scan_with_no_enabled_channels_is_noop() {
    let state = test_state().await;
    let library_id = "lib-gftv-empty".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Empty".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    let response = app(state)
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let summary = json_body(response).await;
    assert_eq!(summary["filesSeen"], 0);
    assert_eq!(summary["moviesUpserted"], 0);
    assert_eq!(summary["episodesUpserted"], 0);
}

#[tokio::test]
async fn unfiltered_show_and_movie_lists_exclude_greek_free_tv_rows() {
    let state = test_state().await;
    let library_id = "lib-gftv-catalog".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "GR TV".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(&state.pool, &library_id, ALL_CHANNELS)
        .await
        .expect("channels");
    media_db::upsert_greek_free_tv_title(
        &state.pool,
        &media_db::GreekFreeTvTitleRecord {
            id: "gftv-mega".to_string(),
            library_id: library_id.clone(),
            channel_id: "mega".to_string(),
            title: "Mega".to_string(),
            official_page_url: "https://www.megatv.com/watch/example".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("title");

    for uri in ["/api/shows", "/api/movies"] {
        let response = app(state.clone())
            .oneshot(local(
                Request::builder().uri(uri).body(Body::empty()).unwrap(),
            ))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let rows = json_body(response).await;
        let arr = rows.as_array().expect("array");
        assert!(arr.is_empty(), "{uri} must stay local-only");
    }
}

#[tokio::test]
async fn greek_free_tv_catalog_respects_region() {
    let state = test_state().await;
    let library_id = "lib-gftv-region".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "GR TV".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(&state.pool, &library_id, &["mega"])
        .await
        .expect("channels");
    media_db::upsert_greek_free_tv_title(
        &state.pool,
        &media_db::GreekFreeTvTitleRecord {
            id: "gftv-mega-2".to_string(),
            library_id,
            channel_id: "mega".to_string(),
            title: "Mega".to_string(),
            official_page_url: "https://www.megatv.com/watch/example".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("title");

    let gr = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri("/api/greek-free-tv/channels?region=GR")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(gr.status(), StatusCode::OK);
    let gr_rows = json_body(gr).await.as_array().unwrap().clone();
    assert_eq!(gr_rows.len(), 1);
    assert_eq!(gr_rows[0]["channelId"], "mega");
    assert_eq!(
        gr_rows[0]["officialPageUrl"],
        "https://www.megatv.com/watch/example"
    );

    let default_region = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri("/api/greek-free-tv/channels")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(json_body(default_region).await.as_array().unwrap().len(), 1);

    let us = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/greek-free-tv/channels?region=US")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(us.status(), StatusCode::OK);
    assert!(
        json_body(us).await.as_array().unwrap().is_empty(),
        "non-GR region hides catalog"
    );
}

#[tokio::test]
async fn player_selector_config_requires_bearer() {
    let state = test_state().await;
    let library_id = "lib-gftv-player".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "GR".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(
        &state.pool,
        &library_id,
        &["mega", "ertflix"],
    )
    .await
    .expect("channels");

    let response = app(state.clone())
        .oneshot(
            Request::builder()
                .uri("/api/greek-free-tv/player-selector-config")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}
