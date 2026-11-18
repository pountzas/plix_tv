use std::time::Instant;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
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

    let put = local(Request::builder()
        .method("PUT")
        .uri("/api/progress/abc")
        .header("content-type", "application/json")
        .body(Body::from(r#"{"positionMs":1500}"#))
        .unwrap());
    let put_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(put)
        .await
        .unwrap();
    assert_eq!(put_response.status(), StatusCode::NO_CONTENT);
    let _ = put_response.into_body().collect().await;

    let get = local(Request::builder()
        .uri("/api/progress/abc")
        .body(Body::empty())
        .unwrap());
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
    state
        .sessions
        .lock()
        .expect("sessions")
        .insert(
            "sess-1".into(),
            PlaybackSession {
                target_device_id: Some("tv-1".into()),
                last_activity: Instant::now(),
            },
        );
    let mut app = app(state).into_service();

    let put = local(Request::builder()
        .method("PUT")
        .uri("/api/playback/sess-1/position")
        .header("content-type", "application/json")
        .body(Body::from(r#"{"positionMs":42000}"#))
        .unwrap());
    let put_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(put)
        .await
        .unwrap();
    assert_eq!(put_response.status(), StatusCode::NO_CONTENT);
    let _ = put_response.into_body().collect().await;

    let get = local(Request::builder()
        .uri("/api/playback/sess-1/position")
        .body(Body::empty())
        .unwrap());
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
        .oneshot(
            local(Request::builder()
                .method("PUT")
                .uri("/api/playback/missing/position")
                .header("content-type", "application/json")
                .body(Body::from(r#"{"positionMs":10}"#))
                .unwrap()),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn get_session_position_before_a_report_returns_404() {
    let state = test_state().await;
    state
        .sessions
        .lock()
        .expect("sessions")
        .insert(
            "sess-1".into(),
            PlaybackSession {
                target_device_id: Some("tv-1".into()),
                last_activity: Instant::now(),
            },
        );
    let app = app(state);
    let response = app
        .oneshot(
            local(Request::builder()
                .uri("/api/playback/sess-1/position")
                .body(Body::empty())
                .unwrap()),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn delete_session_drops_reported_position() {
    let state = test_state().await;
    state
        .sessions
        .lock()
        .expect("sessions")
        .insert(
            "sess-1".into(),
            PlaybackSession {
                target_device_id: Some("tv-1".into()),
                last_activity: Instant::now(),
            },
        );
    let mut app = app(state).into_service();

    let put = local(Request::builder()
        .method("PUT")
        .uri("/api/playback/sess-1/position")
        .header("content-type", "application/json")
        .body(Body::from(r#"{"positionMs":42000}"#))
        .unwrap());
    let put_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(put)
        .await
        .unwrap();
    assert_eq!(put_response.status(), StatusCode::NO_CONTENT);
    let _ = put_response.into_body().collect().await;

    let delete = local(Request::builder()
        .method("DELETE")
        .uri("/api/playback/session/sess-1")
        .body(Body::empty())
        .unwrap());
    let delete_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(delete)
        .await
        .unwrap();
    assert_eq!(delete_response.status(), StatusCode::NO_CONTENT);
    let _ = delete_response.into_body().collect().await;

    let get = local(Request::builder()
        .uri("/api/playback/sess-1/position")
        .body(Body::empty())
        .unwrap());
    let get_response = ServiceExt::<Request<Body>>::ready(&mut app)
        .await
        .unwrap()
        .call(get)
        .await
        .unwrap();
    assert_eq!(get_response.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn get_progress_missing_returns_404() {
    let state = test_state().await;
    let app = app(state);

    let response = app
        .oneshot(
            local(Request::builder()
                .uri("/api/progress/unknown-media")
                .body(Body::empty())
                .unwrap()),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::NOT_FOUND);
}
