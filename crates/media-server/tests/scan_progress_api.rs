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
#![allow(clippy::await_holding_lock)] // Test coordinates scan state under a mutex while awaiting HTTP responses.

use std::path::Path;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use media_core::{FakeProbe, LibraryKind, Probe, ProbeError, ProbeResult};
use media_db::{insert_library, LibraryRecord};
use media_server::{app, AppState};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tokio::time::sleep;
use tower::ServiceExt;

mod common;
use common::local;

static SCAN_PROGRESS_TEST_LOCK: Mutex<()> = Mutex::new(());

struct SlowProbe {
    inner: FakeProbe,
    delay: Duration,
}

impl SlowProbe {
    fn new(inner: FakeProbe, delay: Duration) -> Self {
        Self { inner, delay }
    }
}

impl Probe for SlowProbe {
    fn probe(&self, path: &Path) -> Result<ProbeResult, ProbeError> {
        std::thread::sleep(self.delay);
        self.inner.probe(path)
    }
}

async fn test_state_with_probe(probe: Arc<dyn Probe + Send + Sync>) -> AppState {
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

fn movies_fixture_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../media-core/tests/fixtures/lib/Movies")
}

async fn seed_movies_library(state: &AppState, library_id: &str) -> String {
    let library_id = library_id.to_string();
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
    library_id
}

#[tokio::test]
async fn get_scan_reports_progress_while_async_scan_runs() {
    let _lock = SCAN_PROGRESS_TEST_LOCK
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let probe = Arc::new(SlowProbe::new(
        FakeProbe::new(ProbeResult {
            container: String::new(),
            duration_ms: None,
            video: vec![],
            audio: vec![],
            subtitles: vec![],
        }),
        Duration::from_millis(80),
    ));
    let state = test_state_with_probe(probe).await;
    let library_id = seed_movies_library(&state, "lib-movies-progress").await;

    let start = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan?async=true"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(start.status(), StatusCode::ACCEPTED);

    let mut saw_scanning = false;
    let mut saw_progress_sample = false;
    for _ in 0..40 {
        let progress = app(state.clone())
            .oneshot(local(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/libraries/{library_id}/scan"))
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .unwrap();
        assert_eq!(progress.status(), StatusCode::OK);
        let body: serde_json::Value =
            serde_json::from_slice(&progress.into_body().collect().await.unwrap().to_bytes())
                .expect("progress json");
        if body["state"] == "scanning" {
            saw_scanning = true;
            let seen = body["filesSeen"].as_u64().unwrap_or(0);
            let total = body["filesTotal"].as_u64().unwrap_or(0);
            if seen > 0 && total > 0 && seen <= total {
                saw_progress_sample = true;
            }
        }
        if body["state"] == "idle" && saw_scanning {
            assert!(
                saw_progress_sample,
                "expected at least one progress sample with 0 < filesSeen <= filesTotal"
            );
            assert!(body["lastSummary"]["filesSeen"].as_u64().unwrap_or(0) >= 1);
            return;
        }
        sleep(Duration::from_millis(25)).await;
    }
    panic!("expected to observe scanning then idle progress");
}

#[tokio::test]
async fn concurrent_scan_of_same_library_returns_409() {
    let _lock = SCAN_PROGRESS_TEST_LOCK
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let probe = Arc::new(SlowProbe::new(
        FakeProbe::new(ProbeResult {
            container: String::new(),
            duration_ms: None,
            video: vec![],
            audio: vec![],
            subtitles: vec![],
        }),
        Duration::from_millis(200),
    ));
    let state = test_state_with_probe(probe).await;
    let library_id = seed_movies_library(&state, "lib-movies-concurrent").await;

    let first = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan?async=true"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::ACCEPTED);

    let second = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan?async=true"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(second.status(), StatusCode::CONFLICT);
}

#[tokio::test]
async fn list_libraries_includes_persisted_last_scan_after_restart() {
    let _lock = SCAN_PROGRESS_TEST_LOCK
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let probe = Arc::new(FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    }));
    let state = test_state_with_probe(probe).await;
    let library_id = seed_movies_library(&state, "lib-movies-last-scan").await;
    let pool = state.pool.clone();

    let scan = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(scan.status(), StatusCode::OK);

    let relaunched = AppState::new(pool);
    let list = app(relaunched)
        .oneshot(local(
            Request::builder()
                .method("GET")
                .uri("/api/libraries")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(list.status(), StatusCode::OK);
    let libraries: serde_json::Value =
        serde_json::from_slice(&list.into_body().collect().await.unwrap().to_bytes())
            .expect("libraries json");
    let lib = &libraries[0];
    assert_eq!(lib["id"], library_id);
    assert!(lib["lastScan"].is_object());
    assert!(lib["lastScan"]["filesSeen"].as_u64().unwrap_or(0) >= 1);
}

#[tokio::test]
async fn scan_releases_registry_after_missing_library_path_returns_500() {
    let _lock = SCAN_PROGRESS_TEST_LOCK
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let state = test_state_with_probe(Arc::new(FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    })))
    .await;
    let library_id = "lib-movies-missing-path".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Missing".to_string(),
            kind: LibraryKind::Movies,
            path: "Z:\\definitely\\not\\a\\real\\library\\path".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");

    let first = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::INTERNAL_SERVER_ERROR);

    let second = app(state)
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_ne!(
        second.status(),
        StatusCode::CONFLICT,
        "registry must release after failed scan"
    );
}

#[tokio::test]
async fn async_scan_failure_exposes_last_error_on_get() {
    let _lock = SCAN_PROGRESS_TEST_LOCK
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let state = test_state_with_probe(Arc::new(FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    })))
    .await;
    let library_id = "lib-movies-async-error".to_string();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Missing async".to_string(),
            kind: LibraryKind::Movies,
            path: "Z:\\definitely\\not\\a\\real\\library\\path".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");

    let start = app(state.clone())
        .oneshot(local(
            Request::builder()
                .method("POST")
                .uri(format!("/api/libraries/{library_id}/scan?async=true"))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(start.status(), StatusCode::ACCEPTED);

    for _ in 0..40 {
        let progress = app(state.clone())
            .oneshot(local(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/libraries/{library_id}/scan"))
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .unwrap();
        assert_eq!(progress.status(), StatusCode::OK);
        let body: serde_json::Value =
            serde_json::from_slice(&progress.into_body().collect().await.unwrap().to_bytes())
                .expect("progress json");
        if body["state"] == "idle" {
            assert!(body["lastError"].is_string());
            assert!(body["lastErrorAt"].is_string());
            return;
        }
        sleep(Duration::from_millis(25)).await;
    }
    panic!("expected idle scan status with lastError after async failure");
}
