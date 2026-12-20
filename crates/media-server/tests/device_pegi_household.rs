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
)]
use std::convert::Infallible;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use media_core::{LibraryKind, PairingPin};
use media_db::{
    insert_library, set_movie_pegi_age, upsert_media_file, upsert_movie, LibraryRecord,
    MediaFileRecord, MovieRecord,
};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::Service;
use tower::ServiceExt;

mod common;
use common::{lan_peer, local};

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

struct PairedPhone {
    id: String,
    token: String,
}

async fn pair_phone<S>(service: &mut S, state: &AppState, name: &str) -> PairedPhone
where
    S: Service<Request<Body>, Response = Response, Error = Infallible> + Send,
    S::Future: Send,
{
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "424242".into(),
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
                .body(Body::from(format!(
                    r#"{{"pin":"424242","deviceName":"{name}","deviceKind":"phone"}}"#
                )))
                .unwrap(),
        )
        .await
        .expect("pair");
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    PairedPhone {
        id: body["deviceId"].as_str().expect("id").to_string(),
        token: body["token"].as_str().expect("token").to_string(),
    }
}

fn bearer(method: &str, uri: &str, token: &str, body: Option<&str>) -> Request<Body> {
    let mut builder = Request::builder()
        .method(method)
        .uri(uri)
        .header("authorization", format!("Bearer {token}"));
    if body.is_some() {
        builder = builder.header("content-type", "application/json");
    }
    lan_peer(
        builder
            .body(Body::from(body.unwrap_or("").to_string()))
            .unwrap(),
    )
}

fn local_patch(uri: &str, body: &str) -> Request<Body> {
    local(
        Request::builder()
            .method("PATCH")
            .uri(uri)
            .header("content-type", "application/json")
            .body(Body::from(body.to_string()))
            .unwrap(),
    )
}

async fn movie_ids_for_token<S>(service: &mut S, token: &str) -> Vec<String>
where
    S: Service<Request<Body>, Response = Response, Error = Infallible> + Send,
    S::Future: Send,
{
    let response = service
        .call(bearer("GET", "/api/movies", token, None))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    body.as_array()
        .expect("array")
        .iter()
        .map(|row| row["id"].as_str().expect("id").to_string())
        .collect()
}

async fn seed_rated_movies(state: &AppState) -> (String, String, String, String) {
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-pegi".into(),
            name: "Films".into(),
            kind: LibraryKind::Movies,
            path: "/media/films".into(),
            hidden: false,
        },
    )
    .await
    .expect("library");

    let fixture =
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/tiny.bin");
    let path = fixture.to_str().expect("utf8 path");

    let movies = [
        ("movie-pegi-18", "Adults Only", Some(18)),
        ("movie-pegi-16", "Teen drama", Some(16)),
        ("movie-pegi-12", "Family fun", Some(12)),
        ("movie-unrated", "Mystery tape", None),
    ];

    for (id, title, pegi) in movies {
        upsert_movie(
            &state.pool,
            &MovieRecord {
                id: id.into(),
                library_id: "lib-pegi".into(),
                title: title.into(),
                year: Some(2020),
                tmdb_id: None,
                pegi_age: pegi,
            },
        )
        .await
        .expect("movie");
        set_movie_pegi_age(&state.pool, id, pegi)
            .await
            .expect("pegi");
        let file_id = format!("file-{id}");
        upsert_media_file(
            &state.pool,
            &MediaFileRecord {
                id: file_id,
                library_id: "lib-pegi".into(),
                path: path.into(),
                movie_id: Some(id.into()),
                episode_id: None,
                edition: None,
            },
        )
        .await
        .expect("file");
    }

    (
        "movie-pegi-18".into(),
        "movie-pegi-16".into(),
        "movie-pegi-12".into(),
        "movie-unrated".into(),
    )
}

#[tokio::test]
async fn four_phone_household_pegi_enforcement() {
    let state = test_state_lan().await;
    let (id18, id16, id12, id_unrated) = seed_rated_movies(&state).await;
    let mut service = app(state.clone()).into_service();

    let adult_a = pair_phone(&mut service, &state, "Adult A").await;
    let adult_b = pair_phone(&mut service, &state, "Adult B").await;
    let kid16 = pair_phone(&mut service, &state, "Kid 16").await;
    let kid12 = pair_phone(&mut service, &state, "Kid 12").await;

    for adult_id in [&adult_a.id, &adult_b.id] {
        let response = service
            .call(local_patch(
                &format!("/api/devices/{adult_id}/admin"),
                r#"{"isAdmin":true}"#,
            ))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::NO_CONTENT);
        let _ = response.into_body().collect().await;
    }

    let set16 = service
        .call(local_patch(
            &format!("/api/devices/{}/parental-limit", kid16.id),
            r#"{"maxPegi":16}"#,
        ))
        .await
        .unwrap();
    assert_eq!(set16.status(), StatusCode::NO_CONTENT);
    let _ = set16.into_body().collect().await;

    let set12 = service
        .call(local_patch(
            &format!("/api/devices/{}/parental-limit", kid12.id),
            r#"{"maxPegi":12}"#,
        ))
        .await
        .unwrap();
    assert_eq!(set12.status(), StatusCode::NO_CONTENT);
    let _ = set12.into_body().collect().await;

    let kid16_movies = movie_ids_for_token(&mut service, &kid16.token).await;
    assert!(kid16_movies.contains(&id12));
    assert!(kid16_movies.contains(&id16));
    assert!(!kid16_movies.contains(&id18));
    assert!(!kid16_movies.contains(&id_unrated));

    let kid12_movies = movie_ids_for_token(&mut service, &kid12.token).await;
    assert!(kid12_movies.contains(&id12));
    assert!(!kid12_movies.contains(&id16));
    assert!(!kid12_movies.contains(&id18));
    assert!(!kid12_movies.contains(&id_unrated));

    for adult_token in [&adult_a.token, &adult_b.token] {
        let all = movie_ids_for_token(&mut service, adult_token).await;
        assert!(all.contains(&id18));
        assert!(all.contains(&id16));
        assert!(all.contains(&id12));
        assert!(all.contains(&id_unrated));
    }

    let denied = service
        .call(bearer(
            "PATCH",
            &format!("/api/devices/{}/parental-limit", kid16.id),
            &kid16.token,
            Some(r#"{"maxPegi":18}"#),
        ))
        .await
        .unwrap();
    assert_eq!(denied.status(), StatusCode::FORBIDDEN);
    let _ = denied.into_body().collect().await;

    let admin_phone_grant = service
        .call(bearer(
            "PATCH",
            &format!("/api/devices/{}/admin", kid12.id),
            &adult_a.token,
            Some(r#"{"isAdmin":true}"#),
        ))
        .await
        .unwrap();
    assert_eq!(admin_phone_grant.status(), StatusCode::FORBIDDEN);
    let _ = admin_phone_grant.into_body().collect().await;

    let adult_sets_kid = service
        .call(bearer(
            "PATCH",
            &format!("/api/devices/{}/parental-limit", kid12.id),
            &adult_a.token,
            Some(r#"{"maxPegi":16}"#),
        ))
        .await
        .unwrap();
    assert_eq!(adult_sets_kid.status(), StatusCode::NO_CONTENT);
    let _ = adult_sets_kid.into_body().collect().await;

    let blocked_playback = service
        .call(bearer(
            "POST",
            "/api/playback/session",
            &kid12.token,
            Some(r#"{"mediaId":"file-movie-pegi-18","mediaKind":"movie"}"#),
        ))
        .await
        .unwrap();
    assert_eq!(blocked_playback.status(), StatusCode::NOT_FOUND);
    let _ = blocked_playback.into_body().collect().await;

    let grant_kid_admin = service
        .call(local_patch(
            &format!("/api/devices/{}/admin", kid16.id),
            r#"{"isAdmin":true}"#,
        ))
        .await
        .unwrap();
    assert_eq!(grant_kid_admin.status(), StatusCode::NO_CONTENT);
    let _ = grant_kid_admin.into_body().collect().await;

    let admin_parental_patch = service
        .call(local_patch(
            &format!("/api/devices/{}/parental-limit", adult_a.id),
            r#"{"maxPegi":12}"#,
        ))
        .await
        .unwrap();
    assert_eq!(admin_parental_patch.status(), StatusCode::FORBIDDEN);
    let _ = admin_parental_patch.into_body().collect().await;

    let clear_limit = service
        .call(bearer(
            "PATCH",
            &format!("/api/devices/{}/parental-limit", kid12.id),
            &adult_a.token,
            Some(r#"{"maxPegi":null}"#),
        ))
        .await
        .unwrap();
    assert_eq!(clear_limit.status(), StatusCode::NO_CONTENT);
    let _ = clear_limit.into_body().collect().await;

    let kid12_after_clear = movie_ids_for_token(&mut service, &kid12.token).await;
    assert!(kid12_after_clear.contains(&id_unrated));
    assert!(kid12_after_clear.contains(&id18));

    let cleared = movie_ids_for_token(&mut service, &kid16.token).await;
    assert!(cleared.contains(&id18));
    assert!(cleared.contains(&id_unrated));
}

#[tokio::test]
async fn movie_versions_respects_pegi_limit() {
    let state = test_state_lan().await;
    let (id18, _id16, id12, _) = seed_rated_movies(&state).await;
    let mut service = app(state.clone()).into_service();
    let kid12 = pair_phone(&mut service, &state, "Kid versions").await;
    let set12 = service
        .call(local_patch(
            &format!("/api/devices/{}/parental-limit", kid12.id),
            r#"{"maxPegi":12}"#,
        ))
        .await
        .unwrap();
    assert_eq!(set12.status(), StatusCode::NO_CONTENT);
    let _ = set12.into_body().collect().await;

    let allowed = service
        .call(bearer(
            "GET",
            &format!("/api/movies/{id12}/versions"),
            &kid12.token,
            None,
        ))
        .await
        .unwrap();
    assert_eq!(allowed.status(), StatusCode::OK);

    let blocked = service
        .call(bearer(
            "GET",
            &format!("/api/movies/{id18}/versions"),
            &kid12.token,
            None,
        ))
        .await
        .unwrap();
    assert_eq!(blocked.status(), StatusCode::NOT_FOUND);
}
