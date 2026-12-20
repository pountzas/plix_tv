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
use axum::extract::Path;
use axum::http::Request;
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use http_body_util::BodyExt;
use media_core::{
    encode_path_segment, stable_episode_id, stable_season_id, stable_show_id, LibraryKind,
};
use media_db::{
    insert_library, upsert_media_file, upsert_show_tree, EpisodeRecord, LibraryRecord,
    MediaFileRecord, SeasonRecord, ShowRecord,
};
use media_server::{app, sync_show_episodes_from_tmdb, AppState, TmdbClient};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tokio::net::TcpListener;
use tower::ServiceExt;

mod common;
use common::local;

const TMDB_SHOW_ID: i32 = 42_001;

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

async fn tv_detail(Path(show_id): Path<i32>) -> Response {
    if show_id != TMDB_SHOW_ID {
        return StatusCode::NOT_FOUND.into_response();
    }
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/json")],
        Body::from(r#"{"seasons":[{"season_number":1,"episode_count":3}]}"#),
    )
        .into_response()
}

async fn tv_season(Path((show_id, season)): Path<(i32, i32)>) -> Response {
    if show_id != TMDB_SHOW_ID || season != 1 {
        return StatusCode::NOT_FOUND.into_response();
    }
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "application/json")],
        Body::from(
            r#"{"episodes":[
                {"episode_number":1,"name":"First"},
                {"episode_number":2,"name":"Second"},
                {"episode_number":3,"name":"Third"}
            ]}"#,
        ),
    )
        .into_response()
}

async fn spawn_tmdb_tv_detail_error() -> TmdbClient {
    async fn tv_detail_error(Path(show_id): Path<i32>) -> Response {
        if show_id != TMDB_SHOW_ID {
            return StatusCode::NOT_FOUND.into_response();
        }
        StatusCode::INTERNAL_SERVER_ERROR.into_response()
    }

    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("addr");
    let app = Router::new().route("/tv/{show_id}", get(tv_detail_error));
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let base = format!("http://{addr}");
    TmdbClient::with_bases(&base, &base, Some("test-key".into()))
}

async fn spawn_tmdb_tv_fake() -> TmdbClient {
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("addr");
    let app = Router::new()
        .route("/tv/{show_id}", get(tv_detail))
        .route("/tv/{show_id}/season/{season}", get(tv_season));
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    let base = format!("http://{addr}");
    TmdbClient::with_bases(&base, &base, Some("test-key".into()))
}

async fn seed_show_with_two_episodes(state: &AppState) -> (String, String) {
    let library_id = "lib-tv".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "TV".to_string(),
            kind: LibraryKind::Tv,
            path: "/unused".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("library");

    let show_id = stable_show_id(&library_id, "Sync Show");
    let season_id = stable_season_id(&show_id, 1);
    let show = ShowRecord {
        id: show_id.clone(),
        library_id: library_id.clone(),
        title: "Sync Show".to_string(),
        tmdb_id: Some(TMDB_SHOW_ID),
        pegi_age: None,
    };
    let season = SeasonRecord {
        id: season_id.clone(),
        show_id: show_id.clone(),
        season_number: 1,
    };

    for episode_number in [1, 2] {
        let episode_id = stable_episode_id(&season_id, episode_number);
        let episode = EpisodeRecord {
            id: episode_id.clone(),
            season_id: season_id.clone(),
            episode_number,
            title: None,
        };
        upsert_show_tree(&state.pool, &show, &season, &episode)
            .await
            .expect("upsert tree");
        upsert_media_file(
            &state.pool,
            &MediaFileRecord {
                id: episode_id.clone(),
                library_id: library_id.clone(),
                path: format!(r"C:\tv\S01E0{episode_number}.mkv"),
                movie_id: None,
                episode_id: Some(episode_id),
                edition: None,
            },
        )
        .await
        .expect("media file");
    }
    (show_id, library_id)
}

#[tokio::test]
async fn sync_marks_expected_episodes_missing_in_list_and_detail() {
    let state = test_state().await;
    let (show_id, _) = seed_show_with_two_episodes(&state).await;
    let tmdb = spawn_tmdb_tv_fake().await;
    let show = media_db::get_show(&state.pool, &show_id)
        .await
        .expect("get")
        .expect("show");
    sync_show_episodes_from_tmdb(&state.pool, &tmdb, &show).await;

    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/shows/{}/episodes",
                    encode_path_segment(&show_id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let episodes: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    let listed = episodes.as_array().expect("array");
    assert_eq!(listed.len(), 3);
    let by_number: std::collections::HashMap<_, _> = listed
        .iter()
        .map(|row| (row["episodeNumber"].as_i64().unwrap(), row))
        .collect();
    assert_eq!(by_number[&1]["missing"], false);
    assert_eq!(by_number[&2]["missing"], false);
    assert_eq!(by_number[&3]["missing"], true);
    assert_eq!(by_number[&3]["title"], "Third");

    let detail = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!("/api/shows/{}", encode_path_segment(&show_id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(detail.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&detail.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(body["episodeCount"], 2);
    assert_eq!(body["expectedEpisodeCount"], 3);
    assert_eq!(body["seasons"][0]["episodeCount"], 2);
    assert_eq!(body["seasons"][0]["expectedEpisodeCount"], 3);
}

#[tokio::test]
async fn missing_episode_detail_and_playback_are_not_found() {
    let state = test_state().await;
    let (show_id, _) = seed_show_with_two_episodes(&state).await;
    let season_id = stable_season_id(&show_id, 1);
    let missing_id = stable_episode_id(&season_id, 3);
    let tmdb = spawn_tmdb_tv_fake().await;
    let show = media_db::get_show(&state.pool, &show_id)
        .await
        .expect("get")
        .expect("show");
    sync_show_episodes_from_tmdb(&state.pool, &tmdb, &show).await;

    let detail = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/episodes/{}",
                    encode_path_segment(&missing_id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(detail.status(), StatusCode::NOT_FOUND);

    let session = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(format!(
                    r#"{{"mediaId":{},"mediaKind":"episode"}}"#,
                    serde_json::to_string(&missing_id).unwrap()
                )))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(session.status(), StatusCode::NOT_FOUND);
    assert!(
        state.sessions.lock().expect("sessions").is_empty(),
        "missing episode must not create a playback session"
    );

    let stream = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!("/stream/{}", encode_path_segment(&missing_id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(stream.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn tmdb_detail_failure_keeps_on_disk_episodes_only() {
    let state = test_state().await;
    let (show_id, _) = seed_show_with_two_episodes(&state).await;
    let tmdb = spawn_tmdb_tv_detail_error().await;
    let show = media_db::get_show(&state.pool, &show_id)
        .await
        .expect("get")
        .expect("show");
    sync_show_episodes_from_tmdb(&state.pool, &tmdb, &show).await;

    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/shows/{}/episodes",
                    encode_path_segment(&show_id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let episodes: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    let listed = episodes.as_array().expect("array");
    assert_eq!(listed.len(), 2);
    for row in listed {
        assert_eq!(row["missing"], false);
    }

    let detail = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!("/api/shows/{}", encode_path_segment(&show_id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(detail.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&detail.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(body["episodeCount"], 2);
    assert_eq!(body["expectedEpisodeCount"], 2);
}

#[tokio::test]
async fn show_without_tmdb_id_never_gets_placeholder_episodes() {
    let state = test_state().await;
    let (show_id, _) = seed_show_with_two_episodes(&state).await;
    let show = media_db::get_show(&state.pool, &show_id)
        .await
        .expect("get")
        .expect("show");
    let show = ShowRecord {
        tmdb_id: None,
        ..show
    };
    sqlx::query("UPDATE shows SET tmdb_id = NULL WHERE id = ?")
        .bind(&show_id)
        .execute(&state.pool)
        .await
        .expect("clear tmdb_id");

    let tmdb = spawn_tmdb_tv_fake().await;
    sync_show_episodes_from_tmdb(&state.pool, &tmdb, &show).await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/shows/{}/episodes",
                    encode_path_segment(&show_id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let episodes: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    let listed = episodes.as_array().expect("array");
    assert_eq!(listed.len(), 2);
    for row in listed {
        assert_eq!(row["missing"], false);
    }
}
