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
use std::time::Instant;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::encode_path_segment;
use media_server::{app, AppState, PlaybackSession};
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
async fn put_then_get_progress_via_http() {
    let state = test_state().await;
    let mut app = app(state).into_service();

    let put = local(
        Request::builder()
            .method("PUT")
            .uri("/api/progress/abc")
            .header("content-type", "application/json")
            .body(Body::from(r#"{"positionMs":1500}"#))
            .unwrap(),
    );
    let put_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(put)
        .await
        .unwrap();
    assert_eq!(put_response.status(), StatusCode::NO_CONTENT);
    let _ = put_response.into_body().collect().await;

    let get = local(
        Request::builder()
            .uri("/api/progress/abc")
            .body(Body::empty())
            .unwrap(),
    );
    let get_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(get)
        .await
        .unwrap();
    assert_eq!(get_response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&get_response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(body["positionMs"], 1500);
}

#[tokio::test]
async fn put_then_get_session_position() {
    let state = test_state().await;
    state.sessions.lock().expect("sessions").insert(
        "sess-1".into(),
        PlaybackSession {
            target_device_id: Some("tv-1".into()),
            last_activity: Instant::now(),
        },
    );
    let mut app = app(state).into_service();

    let put = local(
        Request::builder()
            .method("PUT")
            .uri("/api/playback/sess-1/position")
            .header("content-type", "application/json")
            .body(Body::from(r#"{"positionMs":42000}"#))
            .unwrap(),
    );
    let put_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(put)
        .await
        .unwrap();
    assert_eq!(put_response.status(), StatusCode::NO_CONTENT);
    let _ = put_response.into_body().collect().await;

    let get = local(
        Request::builder()
            .uri("/api/playback/sess-1/position")
            .body(Body::empty())
            .unwrap(),
    );
    let get_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(get)
        .await
        .unwrap();
    assert_eq!(get_response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&get_response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(body["positionMs"], 42000);
}

#[tokio::test]
async fn put_session_position_unknown_session_returns_404() {
    let state = test_state().await;
    let app = app(state);
    let response = app
        .oneshot(local(
            Request::builder()
                .method("PUT")
                .uri("/api/playback/missing/position")
                .header("content-type", "application/json")
                .body(Body::from(r#"{"positionMs":10}"#))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn get_session_position_before_a_report_returns_404() {
    let state = test_state().await;
    state.sessions.lock().expect("sessions").insert(
        "sess-1".into(),
        PlaybackSession {
            target_device_id: Some("tv-1".into()),
            last_activity: Instant::now(),
        },
    );
    let app = app(state);
    let response = app
        .oneshot(local(
            Request::builder()
                .uri("/api/playback/sess-1/position")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn delete_session_drops_reported_position() {
    let state = test_state().await;
    state.sessions.lock().expect("sessions").insert(
        "sess-1".into(),
        PlaybackSession {
            target_device_id: Some("tv-1".into()),
            last_activity: Instant::now(),
        },
    );
    let mut app = app(state).into_service();

    let put = local(
        Request::builder()
            .method("PUT")
            .uri("/api/playback/sess-1/position")
            .header("content-type", "application/json")
            .body(Body::from(r#"{"positionMs":42000}"#))
            .unwrap(),
    );
    let put_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(put)
        .await
        .unwrap();
    assert_eq!(put_response.status(), StatusCode::NO_CONTENT);
    let _ = put_response.into_body().collect().await;

    let delete = local(
        Request::builder()
            .method("DELETE")
            .uri("/api/playback/session/sess-1")
            .body(Body::empty())
            .unwrap(),
    );
    let delete_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(delete)
        .await
        .unwrap();
    assert_eq!(delete_response.status(), StatusCode::NO_CONTENT);
    let _ = delete_response.into_body().collect().await;

    let get = local(
        Request::builder()
            .uri("/api/playback/sess-1/position")
            .body(Body::empty())
            .unwrap(),
    );
    let get_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(get)
        .await
        .unwrap();
    assert_eq!(get_response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn put_progress_without_duration_ms_still_works() {
    let state = test_state().await;
    let mut app = app(state).into_service();

    let put = local(
        Request::builder()
            .method("PUT")
            .uri("/api/progress/legacy-client")
            .header("content-type", "application/json")
            .body(Body::from(r#"{"positionMs":2500}"#))
            .unwrap(),
    );
    let put_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(put)
        .await
        .unwrap();
    assert_eq!(put_response.status(), StatusCode::NO_CONTENT);

    let get = local(
        Request::builder()
            .uri("/api/progress/legacy-client")
            .body(Body::empty())
            .unwrap(),
    );
    let get_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(get)
        .await
        .unwrap();
    assert_eq!(get_response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&get_response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(body["positionMs"], 2500);
}

async fn put_progress_http(state: &AppState, media_id: &str, body: &str) {
    let encoded = encode_path_segment(media_id);
    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("PUT")
                .uri(format!("/api/progress/{encoded}"))
                .header("content-type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn continue_watching_lists_in_progress_newest_first() {
    use media_core::{
        stable_episode_id, stable_movie_id, stable_season_id, stable_show_id, LibraryKind,
    };
    use media_db::{
        insert_library, upsert_media_file, upsert_movie, upsert_show_tree, EpisodeRecord,
        LibraryRecord, MediaFileRecord, MovieRecord, SeasonRecord, ShowRecord,
    };

    let state = test_state().await;
    let library_id = "lib-mixed".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Mixed".to_string(),
            kind: LibraryKind::Movies,
            path: "/x".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("library");

    let movie_id = stable_movie_id(&library_id, "Heat", Some(1995));
    let ronin_id = stable_movie_id(&library_id, "Ronin", Some(1998));
    let unstarted_id = stable_movie_id(&library_id, "Unstarted", None);
    upsert_movie(
        &state.pool,
        &MovieRecord {
            id: movie_id.clone(),
            library_id: library_id.clone(),
            title: "Heat".to_string(),
            year: Some(1995),
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("movie");
    upsert_media_file(
        &state.pool,
        &MediaFileRecord {
            id: movie_id.clone(),
            library_id: library_id.clone(),
            path: "/x/heat.mkv".to_string(),
            movie_id: Some(movie_id.clone()),
            episode_id: None,
            edition: None,
        },
    )
    .await
    .expect("file");

    for (id, title, year) in [
        (ronin_id.clone(), "Ronin", Some(1998)),
        (unstarted_id.clone(), "Unstarted", None),
    ] {
        upsert_movie(
            &state.pool,
            &MovieRecord {
                id: id.clone(),
                library_id: library_id.clone(),
                title: title.to_string(),
                year,
                tmdb_id: None,
                pegi_age: None,
            },
        )
        .await
        .expect("movie");
        upsert_media_file(
            &state.pool,
            &MediaFileRecord {
                id: id.clone(),
                library_id: library_id.clone(),
                path: format!("/x/{title}.mkv"),
                movie_id: Some(id),
                episode_id: None,
                edition: None,
            },
        )
        .await
        .expect("file");
    }

    let show = ShowRecord {
        id: stable_show_id(&library_id, "The Bear"),
        library_id: library_id.clone(),
        title: "The Bear".to_string(),
        tmdb_id: None,
        pegi_age: None,
    };
    let season = SeasonRecord {
        id: stable_season_id(&show.id, 2),
        show_id: show.id.clone(),
        season_number: 2,
    };
    let episode = EpisodeRecord {
        id: stable_episode_id(&season.id, 4),
        season_id: season.id.clone(),
        episode_number: 4,
        title: Some("Honeydew".to_string()),
    };
    upsert_show_tree(&state.pool, &show, &season, &episode)
        .await
        .expect("show tree");
    upsert_media_file(
        &state.pool,
        &MediaFileRecord {
            id: episode.id.clone(),
            library_id: library_id.clone(),
            path: "/x/bear.mkv".to_string(),
            movie_id: None,
            episode_id: Some(episode.id.clone()),
            edition: None,
        },
    )
    .await
    .expect("ep file");

    put_progress_http(
        &state,
        &movie_id,
        r#"{"positionMs":1000,"durationMs":10000}"#,
    )
    .await;
    tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    put_progress_http(
        &state,
        &episode.id,
        r#"{"positionMs":5000,"durationMs":100000}"#,
    )
    .await;
    put_progress_http(&state, &movie_id, r#"{"positionMs":0,"durationMs":10000}"#).await;
    put_progress_http(
        &state,
        &movie_id,
        r#"{"positionMs":9600,"durationMs":10000}"#,
    )
    .await;
    tokio::time::sleep(std::time::Duration::from_millis(5)).await;
    put_progress_http(
        &state,
        &ronin_id,
        r#"{"positionMs":2000,"durationMs":10000}"#,
    )
    .await;
    put_progress_http(
        &state,
        &unstarted_id,
        r#"{"positionMs":0,"durationMs":10000}"#,
    )
    .await;

    let list_response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/continue-watching?limit=20")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(list_response.status(), StatusCode::OK);
    let body: serde_json::Value = serde_json::from_slice(
        &list_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("json");
    let items = body.as_array().expect("array");
    assert_eq!(items.len(), 2);
    assert_eq!(items[0]["mediaId"], ronin_id);
    assert_eq!(items[1]["mediaId"], episode.id);
    assert!(items
        .iter()
        .all(|row| row["mediaId"] != unstarted_id && row["mediaId"] != movie_id));
    assert_eq!(items[1]["mediaKind"], "episode");
    assert_eq!(items[1]["showTitle"], "The Bear");
    assert_eq!(items[1]["seasonNumber"], 2);
    assert_eq!(items[1]["episodeNumber"], 4);
    assert_eq!(items[1]["positionMs"], 5000);
    assert_eq!(items[1]["durationMs"], 100_000);
}

#[tokio::test]
async fn greek_free_tv_opened_title_lists_continue_watching_without_position_ms() {
    use media_core::LibraryKind;
    use media_db::{
        insert_library, upsert_greek_free_tv_title, GreekFreeTvTitleRecord, LibraryRecord,
    };

    let state = test_state().await;
    let library_id = "lib-gftv-cw".to_string();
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
    .expect("library");
    let title_id = "gftv-opened-title".to_string();
    upsert_greek_free_tv_title(
        &state.pool,
        &GreekFreeTvTitleRecord {
            id: title_id.clone(),
            library_id,
            channel_id: "mega".to_string(),
            title: "Official drama".to_string(),
            official_page_url: "https://www.megatv.com/watch/opened".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("title");

    put_progress_http(&state, &title_id, r#"{"opened":true}"#).await;

    let list_response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/continue-watching?limit=20")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(list_response.status(), StatusCode::OK);
    let body: serde_json::Value = serde_json::from_slice(
        &list_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("json");
    let items = body.as_array().expect("array");
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["mediaId"], title_id);
    assert_eq!(items[0]["progressMode"], "opened");
    assert!(items[0].get("positionMs").is_none());
}

#[tokio::test]
async fn greek_free_tv_sentinel_position_without_duration_not_continue_watching() {
    use media_core::LibraryKind;
    use media_db::{
        insert_library, upsert_greek_free_tv_title, GreekFreeTvTitleRecord, LibraryRecord,
    };

    let state = test_state().await;
    let library_id = "lib-gftv-fake".to_string();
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
    .expect("library");
    let title_id = "gftv-fake-pos".to_string();
    upsert_greek_free_tv_title(
        &state.pool,
        &GreekFreeTvTitleRecord {
            id: title_id.clone(),
            library_id,
            channel_id: "mega".to_string(),
            title: "Fake position".to_string(),
            official_page_url: "https://www.megatv.com/watch/fake".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("title");

    put_progress_http(&state, &title_id, r#"{"positionMs":1}"#).await;

    let list_response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/continue-watching?limit=20")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(list_response.status(), StatusCode::OK);
    let body: serde_json::Value = serde_json::from_slice(
        &list_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("json");
    assert_eq!(
        body.as_array().expect("array").as_slice(),
        &[] as &[serde_json::Value]
    );
}

#[tokio::test]
async fn greek_free_tv_mark_watched_removes_from_continue_watching() {
    use media_core::LibraryKind;
    use media_db::{
        insert_library, upsert_greek_free_tv_title, GreekFreeTvTitleRecord, LibraryRecord,
    };

    let state = test_state().await;
    let library_id = "lib-gftv-watched".to_string();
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
    .expect("library");
    let title_id = "gftv-watched-title".to_string();
    upsert_greek_free_tv_title(
        &state.pool,
        &GreekFreeTvTitleRecord {
            id: title_id.clone(),
            library_id,
            channel_id: "mega".to_string(),
            title: "Done".to_string(),
            official_page_url: "https://www.megatv.com/watch/done".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("title");

    put_progress_http(&state, &title_id, r#"{"opened":true}"#).await;
    put_progress_http(&state, &title_id, r#"{"watched":true}"#).await;

    let list_response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri("/api/continue-watching?limit=20")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let body: serde_json::Value = serde_json::from_slice(
        &list_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("json");
    assert_eq!(
        body.as_array().expect("array").as_slice(),
        &[] as &[serde_json::Value]
    );

    let get = local(
        Request::builder()
            .uri(format!("/api/progress/{}", encode_path_segment(&title_id)))
            .body(Body::empty())
            .unwrap(),
    );
    let get_response = app(state).oneshot(get).await.unwrap();
    assert_eq!(get_response.status(), StatusCode::NOT_FOUND);
}

async fn put_progress_status(state: &AppState, media_id: &str, body: &str) -> StatusCode {
    let encoded = encode_path_segment(media_id);
    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("PUT")
                .uri(format!("/api/progress/{encoded}"))
                .header("content-type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        ))
        .await
        .unwrap();
    let status = response.status();
    let _ = response.into_body().collect().await;
    status
}

#[tokio::test]
async fn greek_free_tv_position_progress_uses_position_mode_in_continue_watching() {
    use media_core::LibraryKind;
    use media_db::{
        insert_library, upsert_greek_free_tv_title, GreekFreeTvTitleRecord, LibraryRecord,
    };

    let state = test_state().await;
    let library_id = "lib-gftv-pos".to_string();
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
    .expect("library");
    let title_id = "gftv-pos-title".to_string();
    upsert_greek_free_tv_title(
        &state.pool,
        &GreekFreeTvTitleRecord {
            id: title_id.clone(),
            library_id,
            channel_id: "mega".to_string(),
            title: "Partial".to_string(),
            official_page_url: "https://www.megatv.com/watch/partial".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("title");

    put_progress_http(
        &state,
        &title_id,
        r#"{"positionMs":60000,"durationMs":120000}"#,
    )
    .await;

    let list_response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/continue-watching?limit=20")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let body: serde_json::Value = serde_json::from_slice(
        &list_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("json");
    let items = body.as_array().expect("array");
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["mediaId"], title_id);
    assert_eq!(items[0]["progressMode"], "position");
    assert_eq!(items[0]["positionMs"], 60_000);
}

#[tokio::test]
async fn opened_and_watched_flags_return_400_on_local_media() {
    use media_core::{stable_movie_id, LibraryKind};
    use media_db::{
        insert_library, upsert_media_file, upsert_movie, LibraryRecord, MediaFileRecord,
        MovieRecord,
    };

    let state = test_state().await;
    let library_id = "lib-movies".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: "/media".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("library");
    let movie_id = stable_movie_id(&library_id, "Local", None);
    upsert_movie(
        &state.pool,
        &MovieRecord {
            id: movie_id.clone(),
            library_id: library_id.clone(),
            title: "Local".to_string(),
            year: None,
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("movie");
    upsert_media_file(
        &state.pool,
        &MediaFileRecord {
            id: movie_id.clone(),
            library_id,
            path: "/media/local.mkv".to_string(),
            movie_id: Some(movie_id.clone()),
            episode_id: None,
            edition: None,
        },
    )
    .await
    .expect("file");

    assert_eq!(
        put_progress_status(&state, &movie_id, r#"{"opened":true}"#).await,
        StatusCode::BAD_REQUEST
    );
    assert_eq!(
        put_progress_status(&state, &movie_id, r#"{"watched":true}"#).await,
        StatusCode::BAD_REQUEST
    );
}

#[tokio::test]
async fn unwatched_false_on_never_opened_official_title_not_continue_watching() {
    use media_core::LibraryKind;
    use media_db::{
        insert_library, upsert_greek_free_tv_title, GreekFreeTvTitleRecord, LibraryRecord,
    };

    let state = test_state().await;
    let library_id = "lib-gftv-unwatch".to_string();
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
    .expect("library");
    let title_id = "gftv-unwatch".to_string();
    upsert_greek_free_tv_title(
        &state.pool,
        &GreekFreeTvTitleRecord {
            id: title_id.clone(),
            library_id,
            channel_id: "mega".to_string(),
            title: "Never opened".to_string(),
            official_page_url: "https://www.megatv.com/watch/never".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("title");

    assert_eq!(
        put_progress_status(&state, &title_id, r#"{"watched":false}"#).await,
        StatusCode::NO_CONTENT
    );

    let list_response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/continue-watching?limit=20")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let body: serde_json::Value = serde_json::from_slice(
        &list_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("json");
    assert_eq!(
        body.as_array().expect("array").as_slice(),
        &[] as &[serde_json::Value]
    );
}

#[tokio::test]
async fn greek_free_tv_continue_watching_respects_max_pegi() {
    use media_core::{
        stable_episode_id, stable_season_id, stable_show_id, LibraryKind, PairingPin,
    };
    use media_db::{
        insert_library, set_show_pegi_age, upsert_greek_free_tv_title, upsert_show_tree,
        EpisodeRecord, GreekFreeTvTitleRecord, LibraryRecord, SeasonRecord, ShowRecord,
    };

    use common::lan_peer;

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
    state.lan_enabled = true;

    let library_id = "lib-gftv-pegi".to_string();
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
    .expect("library");

    let unrated_title = "gftv-unrated-title".to_string();
    upsert_greek_free_tv_title(
        &state.pool,
        &GreekFreeTvTitleRecord {
            id: unrated_title.clone(),
            library_id: library_id.clone(),
            channel_id: "mega".to_string(),
            title: "Unrated movie".to_string(),
            official_page_url: "https://www.megatv.com/watch/unrated".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("title");

    let show_ok = ShowRecord {
        id: stable_show_id(&library_id, "Family"),
        library_id: library_id.clone(),
        tmdb_id: None,
        pegi_age: Some(12),
        title: "Family".to_string(),
    };
    let show_adult = ShowRecord {
        id: stable_show_id(&library_id, "Adult"),
        library_id: library_id.clone(),
        tmdb_id: None,
        pegi_age: Some(18),
        title: "Adult".to_string(),
    };
    let season_ok = SeasonRecord {
        id: stable_season_id(&show_ok.id, 1),
        show_id: show_ok.id.clone(),
        season_number: 1,
    };
    let season_adult = SeasonRecord {
        id: stable_season_id(&show_adult.id, 1),
        show_id: show_adult.id.clone(),
        season_number: 1,
    };
    let ep_ok = EpisodeRecord {
        id: stable_episode_id(&season_ok.id, 1),
        season_id: season_ok.id.clone(),
        episode_number: 1,
        title: Some("Kid ep".to_string()),
    };
    let ep_adult = EpisodeRecord {
        id: stable_episode_id(&season_adult.id, 1),
        season_id: season_adult.id.clone(),
        episode_number: 1,
        title: Some("Adult ep".to_string()),
    };
    for (show, season, ep) in [
        (&show_ok, &season_ok, &ep_ok),
        (&show_adult, &season_adult, &ep_adult),
    ] {
        upsert_show_tree(&state.pool, show, season, ep)
            .await
            .expect("tree");
        set_show_pegi_age(&state.pool, &show.id, show.pegi_age)
            .await
            .expect("pegi");
    }

    put_progress_http(&state, &unrated_title, r#"{"opened":true}"#).await;
    put_progress_http(&state, &ep_ok.id, r#"{"opened":true}"#).await;
    put_progress_http(&state, &ep_adult.id, r#"{"opened":true}"#).await;

    let db_kid = media_db::list_continue_watching(&state.pool, 20, Some(12))
        .await
        .expect("db kid cw");
    assert_eq!(db_kid.len(), 1);
    assert_eq!(db_kid[0].media_id, ep_ok.id);

    let mut service = app(state.clone()).into_service();
    *state.pairing_pin.lock().expect("pin") = Some(PairingPin {
        pin: "112233".into(),
        expires_at_unix: u64::MAX,
    });
    let pair = ServiceExt::<Request<Body>>::ready(&mut service)
        .await
        .expect("ready")
        .call(lan_peer(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"112233","deviceName":"Kid","deviceKind":"phone"}"#,
                ))
                .unwrap(),
        ))
        .await
        .expect("pair");
    assert_eq!(pair.status(), StatusCode::OK);
    let pair_json: serde_json::Value =
        serde_json::from_slice(&pair.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let token = pair_json["token"].as_str().expect("token").to_string();
    let device_id = pair_json["deviceId"].as_str().expect("id").to_string();

    let limit = service
        .call(local(
            Request::builder()
                .method("PATCH")
                .uri(format!("/api/devices/{device_id}/parental-limit"))
                .header("content-type", "application/json")
                .body(Body::from(r#"{"maxPegi":12}"#))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(limit.status(), StatusCode::NO_CONTENT);
    let _ = limit.into_body().collect().await;

    let cw = service
        .call(lan_peer(
            Request::builder()
                .uri("/api/continue-watching?limit=20")
                .header("authorization", format!("Bearer {token}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(cw.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&cw.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let ids: Vec<&str> = body
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|row| row["mediaId"].as_str())
        .collect();
    assert_eq!(ids, [ep_ok.id.as_str()]);
    assert!(!ids.contains(&unrated_title.as_str()));
    assert!(!ids.contains(&ep_adult.id.as_str()));
}

#[tokio::test]
async fn get_progress_missing_returns_404() {
    let state = test_state().await;
    let app = app(state);

    let response = app
        .oneshot(local(
            Request::builder()
                .uri("/api/progress/unknown-media")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}
