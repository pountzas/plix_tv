#![allow(clippy::expect_used, clippy::unwrap_used)]
use std::path::Path;
use std::sync::Arc;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{
    encode_path_segment, stable_media_file_id, AudioStream, FakeProbe, LibraryKind, Probe,
    ProbeError, ProbeResult, VideoStream,
};
use media_db::{
    insert_library, replace_streams_for_file, upsert_media_file, upsert_movie, LibraryRecord,
    MediaFileRecord, MovieRecord,
};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

mod common;
use common::local;

struct PathCodecProbe {
    h264_path: String,
    hevc_path: String,
}

impl Probe for PathCodecProbe {
    fn probe(&self, path: &Path) -> Result<ProbeResult, ProbeError> {
        let path = path.to_string_lossy();
        let (codec, height) = if path == self.h264_path {
            ("h264", 1080)
        } else if path == self.hevc_path {
            ("hevc", 2160)
        } else {
            return Err(ProbeError::Ffprobe("unknown fixture path".into()));
        };
        Ok(ProbeResult {
            container: "mkv".into(),
            duration_ms: Some(120_000),
            video: vec![VideoStream {
                index: 0,
                codec: codec.into(),
                width: Some(1920),
                height: Some(height),
            }],
            audio: vec![AudioStream {
                index: 1,
                codec: "aac".into(),
                language: None,
                channels: Some(2),
            }],
            subtitles: vec![],
        })
    }
}

async fn test_state_with_probe(probe: Arc<dyn Probe + Send + Sync>) -> AppState {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);
    let pool = SqlitePool::connect_with(
        SqliteConnectOptions::new()
            .filename(&db_path)
            .create_if_missing(true),
    )
    .await
    .expect("connect");
    sqlx::migrate!("../media-db/migrations")
        .run(&pool)
        .await
        .expect("migrate");
    media_db::ensure_media_file_migrations(&pool)
        .await
        .expect("media migrations");
    let mut state = AppState::new(pool);
    state.probe = probe;
    state
}

fn fixture_path() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/tiny.bin")
}

async fn seed_two_version_movie(state: &AppState) -> (String, String, String) {
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-pb".into(),
            name: "Films".into(),
            kind: LibraryKind::Movies,
            path: "/media/films".into(),
            hidden: false,
        },
    )
    .await
    .expect("library");
    let movie_id = "movie:lib-pb:Dual:2020".to_string();
    upsert_movie(
        &state.pool,
        &MovieRecord {
            id: movie_id.clone(),
            library_id: "lib-pb".into(),
            title: "Dual".into(),
            year: Some(2020),
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("movie");

    let disk = fixture_path();
    let path_h264 = format!("{}\\dual-1080.mkv", disk.parent().unwrap().display());
    let path_hevc = format!("{}\\dual-2160.mkv", disk.parent().unwrap().display());
    std::fs::copy(&disk, &path_h264).expect("copy h264 fixture");
    std::fs::copy(&disk, &path_hevc).expect("copy hevc fixture");

    let id_h264 = stable_media_file_id("lib-pb", &path_h264);
    let id_hevc = stable_media_file_id("lib-pb", &path_hevc);
    for (id, path) in [(&id_h264, &path_h264), (&id_hevc, &path_hevc)] {
        upsert_media_file(
            &state.pool,
            &MediaFileRecord {
                id: id.clone(),
                library_id: "lib-pb".into(),
                path: path.clone(),
                movie_id: Some(movie_id.clone()),
                episode_id: None,
                edition: None,
            },
        )
        .await
        .expect("file");
        let (codec, height) = if *id == id_h264 {
            ("h264", 1080)
        } else {
            ("hevc", 2160)
        };
        replace_streams_for_file(
            &state.pool,
            id,
            &ProbeResult {
                container: "mkv".into(),
                duration_ms: Some(120_000),
                video: vec![VideoStream {
                    index: 0,
                    codec: codec.into(),
                    width: Some(1920),
                    height: Some(height),
                }],
                audio: vec![],
                subtitles: vec![],
            },
        )
        .await
        .expect("streams");
    }
    (movie_id, id_h264, id_hevc)
}

#[tokio::test]
async fn session_with_title_picks_direct_playable_file_in_url() {
    let probe = Arc::new(PathCodecProbe {
        h264_path: String::new(),
        hevc_path: String::new(),
    });
    let state = test_state_with_probe(probe.clone()).await;
    let (movie_id, id_h264, id_hevc) = seed_two_version_movie(&state).await;
    let path_h264 = sqlx::query_scalar::<_, String>("SELECT path FROM media_files WHERE id = ?")
        .bind(&id_h264)
        .fetch_one(&state.pool)
        .await
        .expect("path");
    let path_hevc = sqlx::query_scalar::<_, String>("SELECT path FROM media_files WHERE id = ?")
        .bind(&id_hevc)
        .fetch_one(&state.pool)
        .await
        .expect("path");
    let probe = Arc::new(PathCodecProbe {
        h264_path: path_h264,
        hevc_path: path_hevc,
    });
    let mut state = state;
    state.probe = probe;

    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(format!(
                    r#"{{"mediaId":"{movie_id}","mediaKind":"movie","clientCapabilities":{{"video":["h264"],"audio":["aac"],"containers":["mkv"],"maxWidth":1920,"hdr":[]}}}}"#,
                )))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    assert_eq!(body["mode"], "direct_play");
    let url = body["url"].as_str().expect("url");
    assert_eq!(
        url,
        format!("/stream/{}", encode_path_segment(&id_h264)),
        "expected h264 file id in url"
    );

    let stream = app(state)
        .oneshot(local(
            Request::builder().uri(url).body(Body::empty()).unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(stream.status(), StatusCode::OK);
}

#[tokio::test]
async fn session_with_explicit_file_id_streams_that_file() {
    let state = test_state_with_probe(Arc::new(FakeProbe::new(ProbeResult {
        container: "mkv".into(),
        duration_ms: None,
        video: vec![VideoStream {
            index: 0,
            codec: "hevc".into(),
            width: Some(3840),
            height: Some(2160),
        }],
        audio: vec![],
        subtitles: vec![],
    })))
    .await;
    let (_movie_id, _id_h264, id_hevc) = seed_two_version_movie(&state).await;

    let response = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri("/api/playback/session")
                .header("content-type", "application/json")
                .body(Body::from(format!(
                    r#"{{"mediaId":"{id_hevc}","mediaKind":"movie"}}"#
                )))
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body: serde_json::Value =
        serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
            .expect("json");
    let url = body["url"].as_str().expect("url");
    assert_eq!(url, format!("/stream/{}", encode_path_segment(&id_hevc)));

    let stream = app(state)
        .oneshot(local(
            Request::builder().uri(url).body(Body::empty()).unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(stream.status(), StatusCode::OK);
}
