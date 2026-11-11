use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use media_db::{get_progress, put_progress};
use serde::{Deserialize, Serialize};

use crate::AppState;

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProgressDto {
    pub position_ms: u64,
}

pub async fn put_progress_handler(
    State(state): State<AppState>,
    Path(media_id): Path<String>,
    Json(body): Json<ProgressDto>,
) -> Result<StatusCode, StatusCode> {
    put_progress(&state.pool, &media_id, body.position_ms)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_progress_handler(
    State(state): State<AppState>,
    Path(media_id): Path<String>,
) -> Result<Json<ProgressDto>, StatusCode> {
    let position_ms = get_progress(&state.pool, &media_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;
    Ok(Json(ProgressDto { position_ms }))
}

pub async fn put_session_position(
    State(state): State<AppState>,
    Path(session_id): Path<String>,
    Json(body): Json<ProgressDto>,
) -> Result<StatusCode, StatusCode> {
    if !session_exists(&state, &session_id)? {
        return Err(StatusCode::NOT_FOUND);
    }
    state
        .session_positions
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .insert(session_id, body.position_ms);
    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_session_position(
    State(state): State<AppState>,
    Path(session_id): Path<String>,
) -> Result<Json<ProgressDto>, StatusCode> {
    if !session_exists(&state, &session_id)? {
        return Err(StatusCode::NOT_FOUND);
    }
    let position_ms = state
        .session_positions
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .get(&session_id)
        .copied()
        .ok_or(StatusCode::NOT_FOUND)?;
    Ok(Json(ProgressDto { position_ms }))
}

fn session_exists(state: &AppState, session_id: &str) -> Result<bool, StatusCode> {
    Ok(state
        .sessions
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .contains_key(session_id))
}
