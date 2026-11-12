use std::time::Duration;

use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};

use crate::AppState;

pub async fn master_playlist(
    State(state): State<AppState>,
    Path(session_id): Path<String>,
) -> Result<Response, StatusCode> {
    let out_dir = {
        let jobs = state
            .hls_jobs
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        jobs.get(&session_id)
            .map(|job| job.out_dir.clone())
            .ok_or(StatusCode::NOT_FOUND)?
    };
    state.note_playback_activity(&session_id);
    let playlist = out_dir.join("master.m3u8");
    let mut bytes = None;
    for _ in 0..20 {
        match tokio::fs::read(&playlist).await {
            Ok(read) => {
                bytes = Some(read);
                break;
            }
            Err(_) => tokio::time::sleep(Duration::from_millis(50)).await,
        }
    }
    let bytes = bytes.ok_or(StatusCode::NOT_FOUND)?;
    Ok((
        [(header::CONTENT_TYPE, "application/vnd.apple.mpegurl")],
        Body::from(bytes),
    )
        .into_response())
}

pub async fn hls_segment(
    State(state): State<AppState>,
    Path((session_id, segment)): Path<(String, String)>,
) -> Result<Response, StatusCode> {
    if segment.contains("..") || segment.contains('/') || segment.contains('\\') {
        return Err(StatusCode::NOT_FOUND);
    }
    let out_dir = {
        let jobs = state
            .hls_jobs
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        jobs.get(&session_id)
            .map(|job| job.out_dir.clone())
            .ok_or(StatusCode::NOT_FOUND)?
    };
    let path = out_dir.join(&segment);
    if path.parent() != Some(out_dir.as_path()) {
        return Err(StatusCode::NOT_FOUND);
    }
    state.note_playback_activity(&session_id);
    let bytes = tokio::fs::read(&path)
        .await
        .map_err(|_| StatusCode::NOT_FOUND)?;
    Ok(([(header::CONTENT_TYPE, "video/mp2t")], Body::from(bytes)).into_response())
}
