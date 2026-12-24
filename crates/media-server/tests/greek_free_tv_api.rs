#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::panic,
    clippy::too_many_lines,
    clippy::items_after_statements
)]
use std::convert::Infallible;

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use media_core::{LibraryKind, PairingPin};
use media_db::{insert_library, LibraryRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::{Service, ServiceExt};

mod common;
use common::{lan_peer, local};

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
async fn trusted_local_updates_greek_free_tv_enabled_channels() {
    let state = test_state().await;
    let body = serde_json::json!({
        "name": "Δωρεάν ελληνική TV",
        "kind": "greekFreeTv",
        "enabledChannels": ALL_CHANNELS,
    });
    let created = app(state.clone())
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
    assert_eq!(created.status(), StatusCode::OK);
    let created = json_body(created).await;
    let library_id = created["id"].as_str().unwrap();

    for (channel_id, url) in [
        ("open", "https://example.com/open"),
        ("mega", "https://example.com/mega"),
    ] {
        media_db::upsert_greek_free_tv_title(
            &state.pool,
            &media_db::GreekFreeTvTitleRecord {
                id: media_core::stable_greek_free_tv_title_id(library_id, channel_id, url),
                library_id: library_id.to_string(),
                channel_id: channel_id.to_string(),
                title: channel_id.to_string(),
                official_page_url: url.to_string(),
                poster_image_id: None,
            },
        )
        .await
        .expect("title");
    }

    let update = serde_json::json!({
        "name": "GR free TV",
        "enabledChannels": ["mega", "ertflix"],
    });
    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("PUT")
                .uri(format!("/api/libraries/{library_id}"))
                .header("content-type", "application/json")
                .body(Body::from(update.to_string()))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let updated = json_body(response).await;
    assert_eq!(updated["name"], "GR free TV");
    let enabled: Vec<String> = updated["enabledChannels"]
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_str().unwrap().to_string())
        .collect();
    assert_eq!(enabled, vec!["ertflix".to_string(), "mega".to_string()]);

    let open_titles: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM greek_free_tv_titles WHERE library_id = ? AND channel_id = 'open'",
    )
    .bind(library_id)
    .fetch_one(&state.pool)
    .await
    .unwrap();
    assert_eq!(open_titles, 0);

    let delete = app(state)
        .oneshot(local(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/libraries/{library_id}"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(delete.status(), StatusCode::NO_CONTENT);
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

async fn put_library_local(
    state: &AppState,
    library_id: &str,
    body: serde_json::Value,
) -> StatusCode {
    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("PUT")
                .uri(format!("/api/libraries/{library_id}"))
                .header("content-type", "application/json")
                .body(Body::from(body.to_string()))
                .unwrap(),
        ))
        .await
        .unwrap();
    response.status()
}

#[tokio::test]
async fn put_and_delete_greek_library_forbidden_for_lan_bearer() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let phone = pair_phone(&mut service, &state).await;
    let library_id = "lib-gftv-lan-auth".to_string();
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
    media_db::replace_greek_free_tv_enabled_channels(&state.pool, &library_id, &["mega"])
        .await
        .expect("channels");

    let update_body = serde_json::json!({ "enabledChannels": ["mega"] });
    for method in ["PUT", "DELETE"] {
        let response = service
            .call(lan_peer(
                Request::builder()
                    .method(method)
                    .uri(format!("/api/libraries/{library_id}"))
                    .header(header::AUTHORIZATION, format!("Bearer {}", phone.token))
                    .header("content-type", "application/json")
                    .body(if method == "PUT" {
                        Body::from(update_body.to_string())
                    } else {
                        Body::empty()
                    })
                    .unwrap(),
            ))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::FORBIDDEN, "{method}");
    }
}

#[tokio::test]
async fn put_greek_library_rejects_wrong_kind_and_unknown_id() {
    let state = test_state().await;
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-movies-put".to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: "/movies".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert");

    let status = put_library_local(
        &state,
        "lib-movies-put",
        serde_json::json!({ "enabledChannels": ["mega"] }),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    let status = put_library_local(
        &state,
        "missing-library",
        serde_json::json!({ "enabledChannels": ["mega"] }),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn put_greek_library_rejects_invalid_enabled_channels_and_blank_name() {
    let state = test_state().await;
    let body = serde_json::json!({
        "name": "Δωρεάν ελληνική TV",
        "kind": "greekFreeTv",
        "enabledChannels": ALL_CHANNELS,
    });
    let created = app(state.clone())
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
    let library_id = json_body(created).await["id"].as_str().unwrap().to_string();

    for (label, update) in [
        ("missing channels", serde_json::json!({ "name": "OK" })),
        (
            "empty channels",
            serde_json::json!({ "enabledChannels": [] }),
        ),
        (
            "invalid channel",
            serde_json::json!({ "enabledChannels": ["not-a-channel"] }),
        ),
        (
            "blank name",
            serde_json::json!({ "name": "   ", "enabledChannels": ["mega"] }),
        ),
    ] {
        let status = put_library_local(&state, &library_id, update).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{label}");
    }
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
    assert_eq!(gr_rows[0]["watched"], false);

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

async fn test_state_lan() -> AppState {
    let mut state = test_state().await;
    state.lan_enabled = true;
    state
}

struct PairedDevice {
    token: String,
}

async fn pair_phone<S>(service: &mut S, state: &AppState) -> PairedDevice
where
    S: Service<Request<Body>, Response = Response, Error = Infallible> + Send,
    S::Future: Send,
{
    *state.pairing_pin.lock().expect("pin lock") = Some(PairingPin {
        pin: "123456".into(),
        expires_at_unix: u64::MAX,
    });
    let response = ServiceExt::<Request<Body>>::ready(service)
        .await
        .expect("ready")
        .call(
            Request::builder()
                .method("POST")
                .uri("/api/pairing/complete")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"pin":"123456","deviceName":"Phone","deviceKind":"phone"}"#,
                ))
                .unwrap(),
        )
        .await
        .expect("pair");
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes()).unwrap();
    PairedDevice {
        token: body["token"].as_str().unwrap().to_string(),
    }
}

#[tokio::test]
async fn list_libraries_hides_greek_free_tv_outside_gr() {
    let state = test_state().await;
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-movies".to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: "/media/movies".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-gftv-list".to_string(),
            name: "GR TV".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert gftv");

    let gr = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri("/api/libraries?region=GR")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(gr.status(), StatusCode::OK);
    assert_eq!(json_body(gr).await.as_array().unwrap().len(), 2);

    let us = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/libraries?region=US")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(us.status(), StatusCode::OK);
    let libs = json_body(us).await;
    let kinds: Vec<_> = libs
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["kind"].as_str().unwrap())
        .collect();
    assert_eq!(kinds, vec!["movies"]);
}

#[tokio::test]
async fn catalog_allows_two_titles_on_same_channel() {
    let state = test_state().await;
    let library_id = "lib-gftv-multi".to_string();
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
    for (url, title) in [
        ("https://www.megatv.com/watch/a", "A"),
        ("https://www.megatv.com/watch/b", "B"),
    ] {
        media_db::upsert_greek_free_tv_title(
            &state.pool,
            &media_db::GreekFreeTvTitleRecord {
                id: media_core::stable_greek_free_tv_title_id(&library_id, "mega", url),
                library_id: library_id.clone(),
                channel_id: "mega".to_string(),
                title: title.to_string(),
                official_page_url: url.to_string(),
                poster_image_id: None,
            },
        )
        .await
        .expect("title");
    }

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/greek-free-tv/channels?region=GR")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let rows = json_body(response).await.as_array().unwrap().clone();
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[0]["channelId"], "mega");
    assert_eq!(rows[1]["channelId"], "mega");
}

#[tokio::test]
async fn player_selector_config_returns_payload_with_bearer() {
    let state = test_state_lan().await;
    let mut service = app(state.clone()).into_service();
    let phone = pair_phone(&mut service, &state).await;
    let library_id = "lib-gftv-player-auth".to_string();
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

    let response = service
        .call(lan_peer(
            Request::builder()
                .uri("/api/greek-free-tv/player-selector-config")
                .header(header::AUTHORIZATION, format!("Bearer {}", phone.token))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let config = json_body(response).await;
    assert_eq!(config["version"], 1);
    assert_eq!(config["channels"]["mega"]["playMode"], "webview");
    assert_eq!(config["channels"]["ertflix"]["playMode"], "handoff");
}
