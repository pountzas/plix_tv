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
use std::path::PathBuf;
use std::sync::Arc;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::PairingPin;
use media_core::{
    encode_path_segment, stable_episode_id, stable_movie_id, stable_season_id, stable_show_id,
    AudioStream, FakeProbe, LibraryKind, ProbeResult, SubtitleStream, VideoStream,
};
use media_db::{insert_library, put_progress, LibraryRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::{Service, ServiceExt};

mod common;
use common::{lan_peer, local};

fn movies_fixture_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../media-core/tests/fixtures/lib/Movies")
}

fn shows_fixture_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../media-core/tests/fixtures/lib/Shows")
}

fn rich_probe() -> Arc<dyn media_core::Probe + Send + Sync> {
    Arc::new(FakeProbe::new(ProbeResult {
        container: "mkv".to_string(),
        duration_ms: Some(10_200_000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".to_string(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "ac3".to_string(),
            language: Some("eng".to_string()),
            channels: Some(6),
        }],
        subtitles: vec![SubtitleStream {
            index: 2,
            codec: "subrip".to_string(),
            language: Some("ell".to_string()),
        }],
    }))
}

async fn test_state_with_probe(probe: Arc<dyn media_core::Probe + Send + Sync>) -> AppState {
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
    let mut state = AppState::new(pool);
    state.probe = probe;
    state
}

async fn scan_movies(state: &AppState) -> String {
    let library_id = "lib-movies".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Movies".to_string(),
            kind: LibraryKind::Movies,
            path: movies_fixture_path().to_string_lossy().into_owned(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");

    let response = app(state.clone())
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
    stable_movie_id(&library_id, "Heat", Some(1995))
}

async fn scan_shows(state: &AppState) -> (String, String) {
    let library_id = "lib-tv".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "TV".to_string(),
            kind: LibraryKind::Tv,
            path: shows_fixture_path().to_string_lossy().into_owned(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");

    let response = app(state.clone())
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

    let show_id = stable_show_id(&library_id, "The Bear");
    let season_id = stable_season_id(&show_id, 2);
    let episode_id = stable_episode_id(&season_id, 4);
    (show_id, episode_id)
}

async fn pair_lan_token(state: &AppState) -> String {
    let mut lan = state.clone();
    lan.lan_enabled = true;
    *lan.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let mut app = app(lan).into_service();
    let pair = Request::builder()
        .method("POST")
        .uri("/api/pairing/complete")
        .header("content-type", "application/json")
        .body(Body::from(
            r#"{"pin":"123456","deviceName":"Pixel","deviceKind":"phone"}"#,
        ))
        .unwrap();
    let pair_response = app.ready().await.unwrap().call(pair).await.unwrap();
    assert_eq!(pair_response.status(), StatusCode::OK);
    let paired: serde_json::Value = serde_json::from_slice(
        &pair_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("pair json");
    paired["token"].as_str().expect("token").to_string()
}

fn bearer_get(uri: &str, token: &str) -> Request<Body> {
    lan_peer(
        Request::builder()
            .uri(uri)
            .header("authorization", format!("Bearer {token}"))
            .body(Body::empty())
            .unwrap(),
    )
}

#[tokio::test]
async fn get_movie_detail_returns_expected_fields_for_trusted_local() {
    let state = test_state_with_probe(rich_probe()).await;
    let movie_id = scan_movies(&state).await;
    put_progress(&state.pool, &movie_id, 6_312_000, None)
        .await
        .expect("progress");

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!("/api/movies/{}", encode_path_segment(&movie_id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let detail: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");

    assert_eq!(detail["id"], movie_id);
    assert_eq!(detail["title"], "Heat");
    assert_eq!(detail["year"], 1995);
    assert_eq!(detail["libraryId"], "lib-movies");
    assert_eq!(detail["fileName"], "Heat (1995).mkv");
    assert!(detail["path"]
        .as_str()
        .is_some_and(|p| p.ends_with("Heat (1995).mkv")));
    assert_eq!(detail["durationMs"], 10_200_000);
    assert_eq!(detail["video"]["codec"], "h264");
    assert_eq!(detail["video"]["width"], 1920);
    assert_eq!(detail["video"]["height"], 1080);
    assert_eq!(
        detail["audioTracks"].as_array().expect("audio")[0]["index"],
        1
    );
    assert_eq!(detail["audioTracks"][0]["codec"], "ac3");
    assert_eq!(detail["audioTracks"][0]["language"], "eng");
    assert_eq!(detail["audioTracks"][0]["channels"], 6);
    assert_eq!(
        detail["subtitleTracks"].as_array().expect("subs")[0]["language"],
        "ell"
    );
    assert_eq!(detail["progressMs"], 6_312_000);
    assert_eq!(detail["watched"], false);
}

#[tokio::test]
async fn movie_detail_marks_watched_when_progress_past_threshold() {
    let state = test_state_with_probe(rich_probe()).await;
    let movie_id = scan_movies(&state).await;
    put_progress(&state.pool, &movie_id, 9_700_000, Some(10_000_000))
        .await
        .expect("progress");

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!("/api/movies/{}", encode_path_segment(&movie_id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let detail: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(detail["progressMs"], 9_700_000);
    assert_eq!(detail["durationMs"], 10_000_000);
    assert_eq!(detail["watched"], true);
}

#[tokio::test]
async fn get_episode_detail_returns_expected_fields_for_trusted_local() {
    let state = test_state_with_probe(rich_probe()).await;
    let (show_id, episode_id) = scan_shows(&state).await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/episodes/{}",
                    encode_path_segment(&episode_id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let detail: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");

    assert_eq!(detail["id"], episode_id);
    assert_eq!(detail["showId"], show_id);
    assert_eq!(detail["showTitle"], "The Bear");
    assert_eq!(detail["seasonNumber"], 2);
    assert_eq!(detail["episodeNumber"], 4);
    assert_eq!(detail["fileName"], "The.Bear.S02E04.mkv");
    assert!(detail["path"].as_str().is_some());
    assert_eq!(detail["durationMs"], 10_200_000);
    assert!(detail["progressMs"].is_null());
    assert_eq!(detail["watched"], false);
}

#[tokio::test]
async fn get_movie_detail_unknown_id_returns_404() {
    let state = test_state_with_probe(rich_probe()).await;
    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/movies/missing-movie")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn get_episode_detail_unknown_id_returns_404() {
    let state = test_state_with_probe(rich_probe()).await;
    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/episodes/missing-episode")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn movie_detail_without_bearer_on_lan_returns_401() {
    let mut state = test_state_with_probe(rich_probe()).await;
    state.lan_enabled = true;
    let response = app(state)
        .oneshot(lan_peer(
            Request::builder()
                .uri("/api/movies/movie-x")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn episode_detail_without_bearer_on_lan_returns_401() {
    let mut state = test_state_with_probe(rich_probe()).await;
    state.lan_enabled = true;
    let response = app(state)
        .oneshot(lan_peer(
            Request::builder()
                .uri("/api/episodes/episode-x")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn device_bearer_gets_file_name_but_not_absolute_path() {
    let state = test_state_with_probe(rich_probe()).await;
    let movie_id = scan_movies(&state).await;
    let token = pair_lan_token(&state).await;

    let mut service = app({
        let mut lan = state.clone();
        lan.lan_enabled = true;
        lan
    })
    .into_service();

    let response = service
        .ready()
        .await
        .unwrap()
        .call(bearer_get(
            &format!("/api/movies/{}", encode_path_segment(&movie_id)),
            &token,
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let detail: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(detail["fileName"], "Heat (1995).mkv");
    assert!(detail.get("path").is_none() || detail["path"].is_null());
}

#[tokio::test]
async fn device_bearer_episode_omits_absolute_path() {
    let state = test_state_with_probe(rich_probe()).await;
    let (_, episode_id) = scan_shows(&state).await;
    let token = pair_lan_token(&state).await;

    let mut service = app({
        let mut lan = state.clone();
        lan.lan_enabled = true;
        lan
    })
    .into_service();

    let response = service
        .ready()
        .await
        .unwrap()
        .call(bearer_get(
            &format!("/api/episodes/{}", encode_path_segment(&episode_id)),
            &token,
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let detail: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(detail["fileName"], "The.Bear.S02E04.mkv");
    assert!(detail.get("path").is_none() || detail["path"].is_null());
}
