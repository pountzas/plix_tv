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
use std::future::Future;
use std::path::PathBuf;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{
    encode_path_segment, stable_episode_id, stable_season_id, stable_show_id, LibraryKind,
};
use media_db::{
    insert_library, upsert_media_file, upsert_show_tree, EpisodeRecord, LibraryRecord,
    MediaFileRecord, SeasonRecord, ShowRecord,
};
use media_server::{app, AppState, ArtworkSource};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::{Service, ServiceExt};

const FAKE_SHOW_JPEG: &[u8] = b"\xff\xd8fake";

struct FakeShowArtwork {
    title: String,
    bytes: Vec<u8>,
}

impl ArtworkSource for FakeShowArtwork {
    fn poster_bytes<'a>(
        &'a self,
        _title: &'a str,
        _year: Option<u16>,
    ) -> Pin<Box<dyn Future<Output = Option<Vec<u8>>> + Send + 'a>> {
        Box::pin(async move { None })
    }

    fn show_poster_bytes<'a>(
        &'a self,
        title: &'a str,
    ) -> Pin<Box<dyn Future<Output = Option<Vec<u8>>> + Send + 'a>> {
        let bytes = self.bytes.clone();
        let want = self.title.clone();
        Box::pin(async move { (title == want).then_some(bytes) })
    }
}

mod common;
use common::local;

async fn attach_episode_media_file(pool: &sqlx::SqlitePool, library_id: &str, episode_id: &str) {
    upsert_media_file(
        pool,
        &MediaFileRecord {
            id: episode_id.to_string(),
            library_id: library_id.to_string(),
            path: format!(r"C:\tv\{episode_id}.mkv"),
            movie_id: None,
            episode_id: Some(episode_id.to_string()),
            edition: None,
        },
    )
    .await
    .expect("media file");
}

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
        .oneshot(local(
            Request::builder()
                .uri("/api/shows")
                .body(Body::empty())
                .unwrap(),
        ))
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
    assert_eq!(shows[0]["seasonCount"], 1);
    assert_eq!(shows[0]["episodeCount"], 1);
}

#[tokio::test]
async fn scan_with_fake_provider_persists_show_poster_for_api_and_images() {
    let mut state = test_state().await;
    state.artwork = Arc::new(FakeShowArtwork {
        title: "The Bear".into(),
        bytes: FAKE_SHOW_JPEG.to_vec(),
    });
    let library_id = scan_shows_fixture(&state).await;
    let show_id = stable_show_id(&library_id, "The Bear");
    let poster_url = format!("/images/{}", encode_path_segment(&show_id));

    let mut live = app(state.clone()).into_service();
    let mut saw_poster = false;
    for _ in 0..40 {
        let listed = tower::ServiceExt::ready(&mut live)
            .await
            .unwrap()
            .call(local(
                Request::builder()
                    .uri("/api/shows")
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .unwrap();
        assert_eq!(listed.status(), StatusCode::OK);
        let shows: serde_json::Value =
            serde_json::from_slice(&listed.into_body().collect().await.unwrap().to_bytes())
                .expect("shows json");
        let show = shows
            .as_array()
            .expect("array")
            .iter()
            .find(|show| show["id"] == show_id)
            .expect("the bear");
        if show["posterUrl"] == poster_url {
            saw_poster = true;
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    assert!(saw_poster, "show poster did not appear within 2s");

    let image = app(state)
        .oneshot(local(
            Request::builder()
                .uri(&poster_url)
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(image.status(), StatusCode::OK);
    let body = image.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], FAKE_SHOW_JPEG);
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
        .oneshot(local(
            Request::builder()
                .uri("/api/shows")
                .body(Body::empty())
                .unwrap(),
        ))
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
            hidden: false,
        },
    )
    .await
    .expect("insert library");

    let show = ShowRecord {
        id: stable_show_id(&library_id, "Order Show"),
        library_id: library_id.clone(),
        tmdb_id: None,
        pegi_age: None,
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
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/shows/{}/episodes",
                    encode_path_segment(&show.id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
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
        .oneshot(local(
            Request::builder()
                .uri("/api/shows/missing-show/episodes")
                .body(Body::empty())
                .unwrap(),
        ))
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
async fn get_show_detail_returns_seasons_and_counts() {
    let state = test_state().await;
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

    let show = ShowRecord {
        id: stable_show_id(&library_id, "Detail Show"),
        library_id: library_id.clone(),
        tmdb_id: None,
        pegi_age: None,
        title: "Detail Show".to_string(),
    };
    for (season_number, episode_numbers) in [(1, &[2, 10][..]), (2, &[1][..])] {
        let season = SeasonRecord {
            id: stable_season_id(&show.id, season_number),
            show_id: show.id.clone(),
            season_number,
        };
        for &episode_number in episode_numbers {
            let episode = EpisodeRecord {
                id: stable_episode_id(&season.id, episode_number),
                season_id: season.id.clone(),
                episode_number,
                title: None,
            };
            upsert_show_tree(&state.pool, &show, &season, &episode)
                .await
                .expect("upsert");
            attach_episode_media_file(&state.pool, &library_id, &episode.id).await;
        }
    }

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!("/api/shows/{}", encode_path_segment(&show.id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let detail: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("show detail json");
    assert_eq!(detail["id"], show.id);
    assert_eq!(detail["title"], "Detail Show");
    assert_eq!(detail["libraryId"], library_id);
    assert!(detail["posterUrl"].is_null());
    assert_eq!(detail["seasonCount"], 2);
    assert_eq!(detail["episodeCount"], 3);
    assert_eq!(detail["expectedEpisodeCount"], 3);
    let seasons = detail["seasons"].as_array().expect("seasons array");
    assert_eq!(seasons.len(), 2);
    assert_eq!(seasons[0]["seasonNumber"], 1);
    assert_eq!(seasons[0]["episodeCount"], 2);
    assert_eq!(seasons[0]["expectedEpisodeCount"], 2);
    assert_eq!(seasons[1]["seasonNumber"], 2);
    assert_eq!(seasons[1]["episodeCount"], 1);
    assert_eq!(seasons[1]["expectedEpisodeCount"], 1);
}

#[tokio::test]
async fn get_show_detail_unknown_id_is_404() {
    let state = test_state().await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/shows/missing-show")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn get_show_detail_without_bearer_on_lan_returns_401() {
    let mut state = test_state().await;
    state.lan_enabled = true;

    let response = app(state)
        .oneshot(
            Request::builder()
                .uri("/api/shows/missing-show")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn get_show_list_includes_season_and_episode_counts_for_multi_season_show() {
    let state = test_state().await;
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

    let show = ShowRecord {
        id: stable_show_id(&library_id, "Grid Show"),
        library_id: library_id.clone(),
        tmdb_id: None,
        pegi_age: None,
        title: "Grid Show".to_string(),
    };
    for (season_number, episode_numbers) in [(1, &[1, 2][..]), (2, &[1][..]), (3, &[1, 2, 3][..])] {
        let season = SeasonRecord {
            id: stable_season_id(&show.id, season_number),
            show_id: show.id.clone(),
            season_number,
        };
        for &episode_number in episode_numbers {
            let episode = EpisodeRecord {
                id: stable_episode_id(&season.id, episode_number),
                season_id: season.id.clone(),
                episode_number,
                title: None,
            };
            upsert_show_tree(&state.pool, &show, &season, &episode)
                .await
                .expect("upsert");
            attach_episode_media_file(&state.pool, &library_id, &episode.id).await;
        }
    }

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/api/shows")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let listed: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("shows json");
    let show_row = listed
        .as_array()
        .expect("array")
        .iter()
        .find(|row| row["id"] == show.id)
        .expect("show in list");
    assert_eq!(show_row["seasonCount"], 3);
    assert_eq!(show_row["episodeCount"], 6);
}

async fn put_progress(state: &AppState, media_id: &str, body: &str) {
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
async fn episode_list_includes_progress_and_watched() {
    let state = test_state().await;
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

    let show = ShowRecord {
        id: stable_show_id(&library_id, "Progress Show"),
        library_id: library_id.clone(),
        tmdb_id: None,
        pegi_age: None,
        title: "Progress Show".to_string(),
    };
    let season = SeasonRecord {
        id: stable_season_id(&show.id, 1),
        show_id: show.id.clone(),
        season_number: 1,
    };
    let watched_ep = EpisodeRecord {
        id: stable_episode_id(&season.id, 1),
        season_id: season.id.clone(),
        episode_number: 1,
        title: None,
    };
    let in_progress_ep = EpisodeRecord {
        id: stable_episode_id(&season.id, 2),
        season_id: season.id.clone(),
        episode_number: 2,
        title: None,
    };
    for ep in [&watched_ep, &in_progress_ep] {
        upsert_show_tree(&state.pool, &show, &season, ep)
            .await
            .expect("upsert");
    }

    put_progress(
        &state,
        &watched_ep.id,
        r#"{"positionMs":9500,"durationMs":10000}"#,
    )
    .await;
    put_progress(
        &state,
        &in_progress_ep.id,
        r#"{"positionMs":1000,"durationMs":10000}"#,
    )
    .await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/shows/{}/episodes",
                    encode_path_segment(&show.id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let listed: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("episodes json");
    let by_number: std::collections::HashMap<i64, &serde_json::Value> = listed
        .as_array()
        .expect("array")
        .iter()
        .map(|row| (row["episodeNumber"].as_i64().unwrap(), row))
        .collect();
    assert_eq!(by_number[&1]["progressMs"], 9500);
    assert_eq!(by_number[&1]["watched"], true);
    assert_eq!(by_number[&2]["progressMs"], 1000);
    assert_eq!(by_number[&2]["watched"], false);
    assert_eq!(by_number[&1]["durationMs"], 10_000);
    assert_eq!(by_number[&2]["durationMs"], 10_000);
}

#[tokio::test]
async fn greek_free_tv_show_resume_episode_is_last_opened_unwatched() {
    use media_core::{stable_episode_id, stable_season_id, stable_show_id};
    use media_db::{upsert_show_tree, EpisodeRecord, SeasonRecord, ShowRecord};

    let state = test_state().await;
    let library_id = "lib-gftv-resume".to_string();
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
    .expect("insert library");

    let show = ShowRecord {
        id: stable_show_id(&library_id, "GR Series"),
        library_id: library_id.clone(),
        tmdb_id: None,
        pegi_age: None,
        title: "GR Series".to_string(),
    };
    let season = SeasonRecord {
        id: stable_season_id(&show.id, 1),
        show_id: show.id.clone(),
        season_number: 1,
    };
    let ep1 = EpisodeRecord {
        id: stable_episode_id(&season.id, 1),
        season_id: season.id.clone(),
        episode_number: 1,
        title: Some("First".to_string()),
    };
    let ep2 = EpisodeRecord {
        id: stable_episode_id(&season.id, 2),
        season_id: season.id.clone(),
        episode_number: 2,
        title: Some("Second".to_string()),
    };
    for ep in [&ep1, &ep2] {
        upsert_show_tree(&state.pool, &show, &season, ep)
            .await
            .expect("upsert");
    }

    put_progress(&state, &ep1.id, r#"{"opened":true}"#).await;
    tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    put_progress(&state, &ep2.id, r#"{"opened":true}"#).await;

    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri(format!("/api/shows/{}", encode_path_segment(&show.id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let detail: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("show detail json");
    assert_eq!(detail["resumeEpisodeId"], ep2.id);

    let episodes_response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/shows/{}/episodes",
                    encode_path_segment(&show.id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let listed: serde_json::Value = serde_json::from_slice(
        &episodes_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("episodes json");
    let by_id: std::collections::HashMap<String, &serde_json::Value> = listed
        .as_array()
        .expect("array")
        .iter()
        .map(|row| (row["id"].as_str().unwrap().to_string(), row))
        .collect();
    assert_eq!(by_id[&ep2.id]["progressMode"], "opened");
    assert!(by_id[&ep2.id].get("progressMs").is_none());
    assert_eq!(by_id[&ep2.id]["watched"], false);

    put_progress(&state, &ep2.id, r#"{"watched":true}"#).await;
    let after_watched = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/shows/{}/episodes",
                    encode_path_segment(&show.id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let after_json: serde_json::Value = serde_json::from_slice(
        &after_watched
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("episodes after watched");
    let after_by_id: std::collections::HashMap<String, &serde_json::Value> = after_json
        .as_array()
        .expect("array")
        .iter()
        .map(|row| (row["id"].as_str().unwrap().to_string(), row))
        .collect();
    assert_eq!(after_by_id[&ep2.id]["watched"], true);

    let resume_ep1 = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri(format!("/api/shows/{}", encode_path_segment(&show.id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let resume_ep1_json: serde_json::Value =
        serde_json::from_slice(&resume_ep1.into_body().collect().await.unwrap().to_bytes())
            .expect("show after ep2 watched");
    assert_eq!(resume_ep1_json["resumeEpisodeId"], ep1.id);

    put_progress(&state, &ep1.id, r#"{"watched":true}"#).await;
    let resume_clear = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!("/api/shows/{}", encode_path_segment(&show.id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let resume_clear_json: serde_json::Value =
        serde_json::from_slice(&resume_clear.into_body().collect().await.unwrap().to_bytes())
            .expect("show after all watched");
    assert!(resume_clear_json["resumeEpisodeId"].is_null());
}

#[tokio::test]
async fn greek_free_tv_episode_position_uses_progress_mode_position() {
    use media_core::{stable_episode_id, stable_season_id, stable_show_id};
    use media_db::{upsert_show_tree, EpisodeRecord, SeasonRecord, ShowRecord};

    let state = test_state().await;
    let library_id = "lib-gftv-ep-pos".to_string();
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
    .expect("insert library");

    let show = ShowRecord {
        id: stable_show_id(&library_id, "GR Position"),
        library_id: library_id.clone(),
        tmdb_id: None,
        pegi_age: None,
        title: "GR Position".to_string(),
    };
    let season = SeasonRecord {
        id: stable_season_id(&show.id, 1),
        show_id: show.id.clone(),
        season_number: 1,
    };
    let ep = EpisodeRecord {
        id: stable_episode_id(&season.id, 1),
        season_id: season.id.clone(),
        episode_number: 1,
        title: Some("Halfway".to_string()),
    };
    upsert_show_tree(&state.pool, &show, &season, &ep)
        .await
        .expect("upsert");

    put_progress(&state, &ep.id, r#"{"positionMs":45000,"durationMs":90000}"#).await;

    let episodes_response = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/shows/{}/episodes",
                    encode_path_segment(&show.id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    let listed: serde_json::Value = serde_json::from_slice(
        &episodes_response
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("episodes json");
    let row = &listed.as_array().expect("array")[0];
    assert_eq!(row["progressMode"], "position");
    assert_eq!(row["progressMs"], 45_000);
}

#[tokio::test]
async fn show_detail_includes_resume_episode_id() {
    let state = test_state().await;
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

    let show = ShowRecord {
        id: stable_show_id(&library_id, "Resume Show"),
        library_id: library_id.clone(),
        tmdb_id: None,
        pegi_age: None,
        title: "Resume Show".to_string(),
    };
    let season = SeasonRecord {
        id: stable_season_id(&show.id, 1),
        show_id: show.id.clone(),
        season_number: 1,
    };
    let ep1 = EpisodeRecord {
        id: stable_episode_id(&season.id, 1),
        season_id: season.id.clone(),
        episode_number: 1,
        title: None,
    };
    let ep2 = EpisodeRecord {
        id: stable_episode_id(&season.id, 2),
        season_id: season.id.clone(),
        episode_number: 2,
        title: None,
    };
    for ep in [&ep1, &ep2] {
        upsert_show_tree(&state.pool, &show, &season, ep)
            .await
            .expect("upsert");
    }

    put_progress(&state, &ep1.id, r#"{"positionMs":100,"durationMs":10000}"#).await;
    tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    put_progress(&state, &ep2.id, r#"{"positionMs":2000,"durationMs":10000}"#).await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!("/api/shows/{}", encode_path_segment(&show.id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let detail: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("show detail json");
    assert_eq!(detail["resumeEpisodeId"], ep2.id);
}

#[tokio::test]
async fn next_episode_crosses_season_and_204_after_last() {
    let state = test_state().await;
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

    let show = ShowRecord {
        id: stable_show_id(&library_id, "Next Show"),
        library_id: library_id.clone(),
        tmdb_id: None,
        pegi_age: None,
        title: "Next Show".to_string(),
    };
    let s1 = SeasonRecord {
        id: stable_season_id(&show.id, 1),
        show_id: show.id.clone(),
        season_number: 1,
    };
    let s1e2 = EpisodeRecord {
        id: stable_episode_id(&s1.id, 2),
        season_id: s1.id.clone(),
        episode_number: 2,
        title: None,
    };
    let s2 = SeasonRecord {
        id: stable_season_id(&show.id, 2),
        show_id: show.id.clone(),
        season_number: 2,
    };
    let s2e1 = EpisodeRecord {
        id: stable_episode_id(&s2.id, 1),
        season_id: s2.id.clone(),
        episode_number: 1,
        title: None,
    };
    upsert_show_tree(&state.pool, &show, &s1, &s1e2)
        .await
        .expect("upsert");
    upsert_show_tree(&state.pool, &show, &s2, &s2e1)
        .await
        .expect("upsert");
    attach_episode_media_file(&state.pool, &library_id, &s1e2.id).await;
    attach_episode_media_file(&state.pool, &library_id, &s2e1.id).await;

    put_progress(
        &state,
        &s2e1.id,
        r#"{"positionMs":3000,"durationMs":10000}"#,
    )
    .await;

    let next_from_s1e2 = app(state.clone())
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/episodes/{}/next",
                    encode_path_segment(&s1e2.id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(next_from_s1e2.status(), StatusCode::OK);
    let next: serde_json::Value = serde_json::from_slice(
        &next_from_s1e2
            .into_body()
            .collect()
            .await
            .unwrap()
            .to_bytes(),
    )
    .expect("next json");
    assert_eq!(next["id"], s2e1.id);
    assert_eq!(next["seasonNumber"], 2);
    assert_eq!(next["episodeNumber"], 1);
    assert_eq!(next["progressMs"], 3000);
    assert_eq!(next["watched"], false);

    let after_last = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!(
                    "/api/episodes/{}/next",
                    encode_path_segment(&s2e1.id)
                ))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(after_last.status(), StatusCode::NO_CONTENT);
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
