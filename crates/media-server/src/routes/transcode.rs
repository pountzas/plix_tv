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
    let playlist = out_dir.join("master.m3u8");
    let bytes = tokio::fs::read(&playlist)
        .await
        .map_err(|_| StatusCode::NOT_FOUND)?;
    Ok((
        [(header::CONTENT_TYPE, "application/vnd.apple.mpegurl")],
        Body::from(bytes),
    )
        .into_response())
}
