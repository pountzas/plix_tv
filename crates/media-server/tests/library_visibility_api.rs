use std::convert::Infallible;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use media_core::LibraryKind;
use media_db::{
    insert_library, put_progress, upsert_media_file, upsert_movie, LibraryRecord, MediaFileRecord,
    MovieRecord,
};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;

mod common;
use common::{lan_peer, local};
use tower::ServiceExt;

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
    state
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
