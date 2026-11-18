use std::path::PathBuf;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{
    encode_path_segment, stable_episode_id, stable_season_id, stable_show_id, LibraryKind,
};
use media_db::{
    insert_library, upsert_show_tree, EpisodeRecord, LibraryRecord, SeasonRecord, ShowRecord,
};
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

fn shows_fixture_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../media-core/tests/fixtures/lib/Shows")
}

async fn scan_shows_fixture(state: &AppState) -> String {
    let library_id = "lib-tv".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "TV".to_string(),
            kind: LibraryKind::Tv,
            path: shows_fixture_path().to_string_lossy().into_owned(),
        },
    )
    .await
    .expect("insert library");

    let response = app(state.clone())
        .oneshot(
            local(Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap()),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let summary: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("scan json");
    assert_eq!(summary["episodesUpserted"], 1);
    library_id
}

#[tokio::test]
async fn get_shows_after_scan_lists_the_bear() {
    let state = test_state().await;
    let library_id = scan_shows_fixture(&state).await;
    let show_id = stable_show_id(&library_id, "The Bear");

    let response = app(state)
        .oneshot(
            local(Request::builder()
                .uri("/api/shows")
                .body(Body::empty())
                .unwrap()),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let listed: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("shows json");
    let shows = listed.as_array().expect("array");
    assert_eq!(shows.len(), 1);
    assert_eq!(shows[0]["id"], show_id);
    assert_eq!(shows[0]["title"], "The Bear");
    assert_eq!(shows[0]["libraryId"], library_id);
    assert!(shows[0]["posterUrl"].is_null());
}

#[tokio::test]
async fn get_shows_poster_url_follows_in_memory_store() {
    let state = test_state().await;
    let library_id = scan_shows_fixture(&state).await;
    let show_id = stable_show_id(&library_id, "The Bear");
    state
        .posters
        .insert(show_id.clone(), b"\xff\xd8fake".to_vec());

    let response = app(state)
        .oneshot(
            local(Request::builder()
                .uri("/api/shows")
                .body(Body::empty())
                .unwrap()),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let listed: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("shows json");
    let poster_url = listed[0]["posterUrl"].as_str().expect("poster url");
    assert_eq!(
        poster_url,
        format!("/images/{}", encode_path_segment(&show_id))
    );
}

#[tokio::test]
async fn get_show_episodes_after_scan_lists_bear_s02e04() {
    let state = test_state().await;
    let library_id = scan_shows_fixture(&state).await;
    let show_id = stable_show_id(&library_id, "The Bear");
    let season_id = stable_season_id(&show_id, 2);
    let episode_id = stable_episode_id(&season_id, 4);

    let response = app(state)
        .oneshot(
            local(Request::builder()
                .uri(format!(
                    "/api/shows/{}/episodes",
                    encode_path_segment(&show_id)
                ))
                .body(Body::empty())
                .unwrap()),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let listed: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("episodes json");
    let episodes = listed.as_array().expect("array");
    assert_eq!(episodes.len(), 1);
    assert_eq!(episodes[0]["id"], episode_id);
    assert_eq!(episodes[0]["seasonNumber"], 2);
    assert_eq!(episodes[0]["episodeNumber"], 4);
    assert!(episodes[0]["title"].is_null());
}

#[tokio::test]
async fn get_show_episodes_orders_by_season_then_episode() {
    let state = test_state().await;
    let library_id = "lib-tv".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "TV".to_string(),
            kind: LibraryKind::Tv,
            path: shows_fixture_path().to_string_lossy().into_owned(),
        },
    )
    .await
    .expect("insert library");

    let show = ShowRecord {
        id: stable_show_id(&library_id, "Order Show"),
        library_id: library_id.clone(),
        title: "Order Show".to_string(),
    };
    // Inserted deliberately out of order: S02E01, S01E10, S01E02.
    for (season_number, episode_number) in [(2, 1), (1, 10), (1, 2)] {
        let season = SeasonRecord {
            id: stable_season_id(&show.id, season_number),
            show_id: show.id.clone(),
            season_number,
        };
        let episode = EpisodeRecord {
            id: stable_episode_id(&season.id, episode_number),
            season_id: season.id.clone(),
            episode_number,
            title: None,
        };
        upsert_show_tree(&state.pool, &show, &season, &episode)
            .await
            .expect("upsert");
    }

    let response = app(state)
        .oneshot(
            local(Request::builder()
                .uri(format!(
                    "/api/shows/{}/episodes",
                    encode_path_segment(&show.id)
                ))
                .body(Body::empty())
                .unwrap()),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let listed: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("episodes json");
    let order: Vec<(i64, i64)> = listed
        .as_array()
        .expect("array")
        .iter()
        .map(|episode| {
            (
                episode["seasonNumber"].as_i64().unwrap(),
                episode["episodeNumber"].as_i64().unwrap(),
            )
        })
        .collect();
    assert_eq!(order, vec![(1, 2), (1, 10), (2, 1)]);
}

#[tokio::test]
async fn get_show_episodes_unknown_id_is_404() {
    let state = test_state().await;

    let response = app(state)
        .oneshot(
            local(
                Request::builder()
                    .uri("/api/shows/missing-show/episodes")
                    .body(Body::empty())
                    .unwrap(),
            ),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn shows_without_bearer_on_lan_returns_401() {
    let mut state = test_state().await;
    state.lan_enabled = true;

    let response = app(state)
        .oneshot(
            Request::builder()
                .uri("/api/shows")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn show_episodes_without_bearer_on_lan_returns_401() {
    let mut state = test_state().await;
    state.lan_enabled = true;

    let response = app(state)
        .oneshot(
            Request::builder()
                .uri("/api/shows/missing-show/episodes")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}
