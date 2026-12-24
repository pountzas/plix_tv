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
use std::convert::Infallible;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use std::path::PathBuf;

use media_core::{
    encode_path_segment, parse_music_file_name, stable_episode_id, stable_memory_item_id,
    stable_season_id, stable_show_id, FakeProbe, LibraryKind, MemoryMediaKind, ProbeResult,
};
use media_db::{
    insert_library, put_progress, upsert_media_file, upsert_memory_item, upsert_movie,
    upsert_parsed_track, upsert_show_tree, EpisodeRecord, LibraryRecord, MediaFileRecord,
    MemoryItemRecord, MovieRecord, SeasonRecord, ShowRecord,
};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;

mod common;
use common::{lan_peer, local};
use tower::ServiceExt;

fn movies_fixture_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../media-core/tests/fixtures/lib/Movies")
}

async fn test_state_lan() -> AppState {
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
    state.probe = std::sync::Arc::new(FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    }));
    state
}

async fn patch_hidden_local<S>(app: &mut S, library_id: &str, hidden: bool) -> StatusCode
where
    S: Service<Request<Body>, Response = Response, Error = Infallible> + Send,
    S::Future: Send,
{
    let body = if hidden {
        r#"{"hidden":true}"#
    } else {
        r#"{"hidden":false}"#
    };
    let response = app
        .call(local(
            Request::builder()
                .method("PATCH")
                .uri(format!("/api/libraries/{library_id}"))
                .header("content-type", "application/json")
                .body(Body::from(body))
                .unwrap(),
        ))
        .await
        .unwrap();
    let status = response.status();
    let _ = response.into_body().collect().await;
    status
}

struct PairedDevice {
    token: String,
}

async fn pair_device<S>(service: &mut S, state: &AppState) -> PairedDevice
where
    S: Service<Request<Body>, Response = Response, Error = Infallible> + Send,
    S::Future: Send,
{
    *state.pairing_pin.lock().expect("pin lock") = Some(media_core::PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let response = ServiceExt::<Request<Body>>::ready(&mut *service)
        .await
        .expect("ready")
        .call(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"123456","deviceName":"TV","deviceKind":"tv"}"#,
                ))
                .unwrap(),
        )
        .await
        .expect("pair");
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    PairedDevice {
        token: body["token"].as_str().expect("token").to_string(),
    }
}

async fn seed_visible_and_hidden_movies(state: &AppState) -> (String, String, String) {
    let visible_lib = "lib-visible".to_string();
    let hidden_lib = "lib-hidden".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: visible_lib.clone(),
            name: "Visible".to_string(),
            kind: LibraryKind::Movies,
            path: "/media/visible".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("visible lib");
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: hidden_lib.clone(),
            name: "Hidden".to_string(),
            kind: LibraryKind::Movies,
            path: "/media/hidden".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("hidden lib");

    let visible_movie_id = "movie-visible".to_string();
    let hidden_movie_id = "movie-hidden".to_string();
    upsert_movie(
        &state.pool,
        &MovieRecord {
            id: visible_movie_id.clone(),
            library_id: visible_lib.clone(),
            title: "Visible Film".to_string(),
            year: Some(2020),
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("visible movie");
    upsert_movie(
        &state.pool,
        &MovieRecord {
            id: hidden_movie_id.clone(),
            library_id: hidden_lib.clone(),
            title: "Hidden Film".to_string(),
            year: Some(2021),
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("hidden movie");

    upsert_media_file(
        &state.pool,
        &MediaFileRecord {
            id: visible_movie_id.clone(),
            library_id: visible_lib.clone(),
            path: "/media/visible/film.mkv".to_string(),
            movie_id: Some(visible_movie_id.clone()),
            episode_id: None,
            edition: None,
        },
    )
    .await
    .expect("visible file");
    upsert_media_file(
        &state.pool,
        &MediaFileRecord {
            id: hidden_movie_id.clone(),
            library_id: hidden_lib.clone(),
            path: "/media/hidden/film.mkv".to_string(),
            movie_id: Some(hidden_movie_id.clone()),
            episode_id: None,
            edition: None,
        },
    )
    .await
    .expect("hidden file");

    put_progress(&state.pool, &hidden_movie_id, 60_000, Some(120_000))
        .await
        .expect("progress");

    (visible_lib, hidden_lib, visible_movie_id)
}

#[tokio::test]
async fn patch_library_hidden_requires_trusted_local() {
    let state = test_state_lan().await;
    let (visible_lib, hidden_lib, _) = seed_visible_and_hidden_movies(&state).await;
    let mut app = app(state.clone()).into_service();
    let tv = pair_device(&mut app, &state).await;

    let hide_uri = format!("/api/libraries/{hidden_lib}");
    let bearer_hide = lan_peer(
        Request::builder()
            .method("PATCH")
            .uri(&hide_uri)
            .header("authorization", format!("Bearer {}", tv.token))
            .header("content-type", "application/json")
            .body(Body::from(r#"{"hidden":true}"#))
            .unwrap(),
    );
    let bearer_resp = app.call(bearer_hide).await.unwrap();
    assert_eq!(bearer_resp.status(), StatusCode::FORBIDDEN);
    let _ = bearer_resp.into_body().collect().await;

    let local_hide = local(
        Request::builder()
            .method("PATCH")
            .uri(&hide_uri)
            .header("content-type", "application/json")
            .body(Body::from(r#"{"hidden":true}"#))
            .unwrap(),
    );
    let local_resp = app.call(local_hide).await.unwrap();
    assert_eq!(local_resp.status(), StatusCode::OK);
    let patched: serde_json::Value =
        serde_json::from_slice(&local_resp.into_body().collect().await.unwrap().to_bytes())
            .expect("patch json");
    assert_eq!(patched["id"], hidden_lib);
    assert_eq!(patched["hidden"], true);

    let list = app
        .call(local(
            Request::builder()
                .uri("/api/libraries")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(list.status(), StatusCode::OK);
    let libraries: serde_json::Value =
        serde_json::from_slice(&list.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let libs = libraries.as_array().expect("array");
    assert_eq!(libs.len(), 2);
    let hidden_entry = libs
        .iter()
        .find(|l| l["id"] == hidden_lib)
        .expect("hidden lib listed");
    assert_eq!(hidden_entry["hidden"], true);
    let visible_entry = libs
        .iter()
        .find(|l| l["id"] == visible_lib)
        .expect("visible lib listed");
    assert_eq!(visible_entry["hidden"], false);

    // Hide via trusted-local for catalog assertions below.
    let _ = visible_lib;
}

#[tokio::test]
async fn hidden_library_titles_absent_from_catalog_and_stream() {
    let state = test_state_lan().await;
    let (_visible_lib, hidden_lib, visible_movie_id) = seed_visible_and_hidden_movies(&state).await;
    let hidden_movie_id = "movie-hidden";
    let mut app = app(state.clone()).into_service();
    let tv = pair_device(&mut app, &state).await;

    let hide_uri = format!("/api/libraries/{hidden_lib}");
    let hide = local(
        Request::builder()
            .method("PATCH")
            .uri(&hide_uri)
            .header("content-type", "application/json")
            .body(Body::from(r#"{"hidden":true}"#))
            .unwrap(),
    );
    assert_eq!(app.call(hide).await.unwrap().status(), StatusCode::OK);

    let movies = app
        .call(lan_peer(
            Request::builder()
                .uri("/api/movies")
                .header("authorization", format!("Bearer {}", tv.token))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(movies.status(), StatusCode::OK);
    let list: serde_json::Value =
        serde_json::from_slice(&movies.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let ids: Vec<&str> = list
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|m| m["id"].as_str())
        .collect();
    assert!(ids.contains(&visible_movie_id.as_str()));
    assert!(!ids.contains(&hidden_movie_id));

    for path in [
        format!("/api/movies/{hidden_movie_id}"),
        format!("/stream/{hidden_movie_id}"),
    ] {
        let resp = app
            .call(lan_peer(
                Request::builder()
                    .uri(&path)
                    .header("authorization", format!("Bearer {}", tv.token))
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::NOT_FOUND, "path {path}");
        let _ = resp.into_body().collect().await;
    }

    let cw = app
        .call(lan_peer(
            Request::builder()
                .uri("/api/continue-watching")
                .header("authorization", format!("Bearer {}", tv.token))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(cw.status(), StatusCode::OK);
    let cw_json: serde_json::Value =
        serde_json::from_slice(&cw.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let cw_ids: Vec<&str> = cw_json
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|r| r["mediaId"].as_str())
        .collect();
    assert!(!cw_ids.contains(&hidden_movie_id));
}

#[tokio::test]
async fn patch_unknown_library_returns_404() {
    let state = test_state_lan().await;
    let mut app = app(state).into_service();
    let status = patch_hidden_local(&mut app, "lib-missing", true).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn hidden_library_playback_session_returns_404() {
    let state = test_state_lan().await;
    let (_visible_lib, hidden_lib, _) = seed_visible_and_hidden_movies(&state).await;
    let hidden_movie_id = "movie-hidden";
    let mut app = app(state.clone()).into_service();
    let tv = pair_device(&mut app, &state).await;
    assert_eq!(
        patch_hidden_local(&mut app, &hidden_lib, true).await,
        StatusCode::OK
    );

    let response = app
        .call(lan_peer(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("authorization", format!("Bearer {}", tv.token))
                .header("content-type", "application/json")
                .body(Body::from(format!(
                    r#"{{"mediaId":"{hidden_movie_id}","mediaKind":"movie"}}"#
                )))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    let _ = response.into_body().collect().await;
}

#[tokio::test]
async fn unhide_library_restores_catalog() {
    let state = test_state_lan().await;
    let (_visible_lib, hidden_lib, _) = seed_visible_and_hidden_movies(&state).await;
    let hidden_movie_id = "movie-hidden";
    let mut app = app(state.clone()).into_service();
    let tv = pair_device(&mut app, &state).await;
    assert_eq!(
        patch_hidden_local(&mut app, &hidden_lib, true).await,
        StatusCode::OK
    );
    assert_eq!(
        patch_hidden_local(&mut app, &hidden_lib, false).await,
        StatusCode::OK
    );

    let movies = app
        .call(lan_peer(
            Request::builder()
                .uri("/api/movies")
                .header("authorization", format!("Bearer {}", tv.token))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let list: serde_json::Value =
        serde_json::from_slice(&movies.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let ids: Vec<&str> = list
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|m| m["id"].as_str())
        .collect();
    assert!(ids.contains(&hidden_movie_id));
}

#[tokio::test]
async fn hidden_tv_music_and_memories_absent_from_catalog() {
    let state = test_state_lan().await;
    let hidden_tv = "lib-tv-hidden".to_string();
    let hidden_music = "lib-music-hidden".to_string();
    let hidden_mem = "lib-mem-hidden".to_string();
    for (id, kind, path) in [
        (hidden_tv.as_str(), LibraryKind::Tv, "/media/tv"),
        (hidden_music.as_str(), LibraryKind::Music, "/media/music"),
        (hidden_mem.as_str(), LibraryKind::Memories, "/media/mem"),
    ] {
        insert_library(
            &state.pool,
            &LibraryRecord {
                id: id.to_string(),
                name: id.to_string(),
                kind,
                path: path.to_string(),
                hidden: false,
            },
        )
        .await
        .expect("lib");
    }

    let show = ShowRecord {
        id: stable_show_id(&hidden_tv, "Secret Show"),
        library_id: hidden_tv.clone(),
        title: "Secret Show".to_string(),
        tmdb_id: None,
        pegi_age: None,
    };
    let season = SeasonRecord {
        id: stable_season_id(&show.id, 1),
        show_id: show.id.clone(),
        season_number: 1,
    };
    let episode = EpisodeRecord {
        id: stable_episode_id(&season.id, 1),
        season_id: season.id.clone(),
        episode_number: 1,
        title: None,
    };
    upsert_show_tree(&state.pool, &show, &season, &episode)
        .await
        .expect("show tree");
    upsert_media_file(
        &state.pool,
        &MediaFileRecord {
            id: "file-ep-1".to_string(),
            library_id: hidden_tv.clone(),
            path: "/media/tv/ep.mkv".to_string(),
            movie_id: None,
            episode_id: Some(episode.id.clone()),
            edition: None,
        },
    )
    .await
    .expect("episode file");

    let track_path = "/media/music/track.mp3";
    let parsed = parse_music_file_name("01 - Artist - Track.mp3").expect("parse");
    upsert_parsed_track(&state.pool, &hidden_music, track_path, &parsed)
        .await
        .expect("track");
    let track_id = format!("track:{hidden_music}:{track_path}");

    let memory_path = "/media/mem/photo.jpg".to_string();
    let memory_id = stable_memory_item_id(&hidden_mem, &memory_path);
    upsert_memory_item(
        &state.pool,
        &MemoryItemRecord {
            id: memory_id.clone(),
            library_id: hidden_mem.clone(),
            path: memory_path,
            media_kind: MemoryMediaKind::Photo,
            taken_at: Some("2024-01-01T00:00:00Z".to_string()),
            width: Some(10),
            height: Some(10),
            duration_ms: None,
        },
        1,
    )
    .await
    .expect("memory");

    let mut app = app(state.clone()).into_service();
    let tv = pair_device(&mut app, &state).await;
    for lib in [&hidden_tv, &hidden_music, &hidden_mem] {
        assert_eq!(
            patch_hidden_local(&mut app, lib, true).await,
            StatusCode::OK
        );
    }

    let bearer = |uri: &str| {
        lan_peer(
            Request::builder()
                .uri(uri)
                .header("authorization", format!("Bearer {}", tv.token))
                .body(Body::empty())
                .unwrap(),
        )
    };

    for uri in ["/api/shows", "/api/music/tracks", "/api/memories"] {
        let resp = app.call(bearer(uri)).await.unwrap();
        assert_eq!(resp.status(), StatusCode::OK, "uri {uri}");
        let json: serde_json::Value =
            serde_json::from_slice(&resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
        assert_eq!(json.as_array().map(Vec::len), Some(0), "uri {uri}");
    }

    let show_uri = format!("/api/shows/{}", encode_path_segment(&show.id));
    let episode_uri = format!("/api/episodes/{}", encode_path_segment(&episode.id));
    for uri in [show_uri, episode_uri, "/api/playback/session".to_string()] {
        let req = if uri == "/api/playback/session" {
            lan_peer(
                Request::builder()
                    .method("POST")
                    .uri(&uri)
                    .header("authorization", format!("Bearer {}", tv.token))
                    .header("content-type", "application/json")
                    .body(Body::from(format!(
                        r#"{{"mediaId":"{}","mediaKind":"episode"}}"#,
                        episode.id
                    )))
                    .unwrap(),
            )
        } else {
            bearer(uri.as_str())
        };
        let resp = app.call(req).await.unwrap();
        assert_eq!(resp.status(), StatusCode::NOT_FOUND, "uri {uri}");
        let _ = resp.into_body().collect().await;
    }

    let thumb = app
        .call(bearer(&format!("/thumbnails/{memory_id}")))
        .await
        .unwrap();
    assert_eq!(thumb.status(), StatusCode::NOT_FOUND);
    let _ = thumb.into_body().collect().await;

    let _ = track_id;
}

#[tokio::test]
async fn trusted_local_can_scan_hidden_library() {
    let state = test_state_lan().await;
    let library_id = "lib-hidden-scan".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Hidden films".to_string(),
            kind: LibraryKind::Movies,
            path: movies_fixture_path().to_string_lossy().into_owned(),
            hidden: false,
        },
    )
    .await
    .expect("library");
    let mut app = app(state.clone()).into_service();
    assert_eq!(
        patch_hidden_local(&mut app, &library_id, true).await,
        StatusCode::OK
    );

    let scan = app
        .call(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(scan.status(), StatusCode::OK);
    let _ = scan.into_body().collect().await;
}
