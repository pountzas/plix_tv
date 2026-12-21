use axum::extract::{Extension, Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::encode_path_segment;
use media_db::{
    get_progress, list_continue_watching, put_progress, record_opened, set_progress_watched,
    ContinueWatchingKind, ContinueWatchingRecord, DbError,
};
use serde::{Deserialize, Serialize};

use crate::auth::{BearerDevice, TrustedLocal};
use crate::parental::viewer_policy;
use crate::AppState;

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProgressWriteDto {
    #[serde(default)]
    pub position_ms: Option<u64>,
    #[serde(default)]
    pub duration_ms: Option<u64>,
    #[serde(default)]
    pub opened: bool,
    #[serde(default)]
    pub watched: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProgressDto {
    pub position_ms: u64,
}

#[derive(Debug, Deserialize)]
pub struct ContinueWatchingQuery {
    #[serde(default = "default_continue_watching_limit")]
    limit: u32,
}

fn default_continue_watching_limit() -> u32 {
    20
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ContinueWatchingItemDto {
    pub media_id: String,
    pub media_kind: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub show_title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub season_number: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub episode_number: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub position_ms: Option<u64>,
    pub progress_mode: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration_ms: Option<u64>,
    pub poster_url: Option<String>,
}

fn to_continue_watching_dto(
    state: &AppState,
    row: ContinueWatchingRecord,
) -> ContinueWatchingItemDto {
    let poster_url = row
        .show_id
        .as_ref()
        .or_else(|| {
            if row.media_kind == ContinueWatchingKind::Movie {
                Some(&row.media_id)
            } else {
                None
            }
        })
        .and_then(|id| {
            state
                .posters
                .contains(id)
                .then(|| format!("/images/{}", encode_path_segment(id)))
        });
    ContinueWatchingItemDto {
        media_id: row.media_id,
        media_kind: row.media_kind.as_str().to_string(),
        title: row.title,
        show_title: row.show_title,
        season_number: row.season_number,
        episode_number: row.episode_number,
        position_ms: row.position_ms,
        progress_mode: row.progress_mode.as_str().to_string(),
        duration_ms: row.duration_ms,
        poster_url,
    }
}

pub async fn put_progress_handler(
    State(state): State<AppState>,
    Path(media_id): Path<String>,
    Json(body): Json<ProgressWriteDto>,
) -> Result<StatusCode, StatusCode> {
    if let Some(watched) = body.watched {
        set_progress_watched(&state.pool, &media_id, watched)
            .await
            .map_err(progress_write_status)?;
        return Ok(StatusCode::NO_CONTENT);
    }
    if body.opened {
        record_opened(&state.pool, &media_id)
            .await
            .map_err(progress_write_status)?;
        return Ok(StatusCode::NO_CONTENT);
    }
    let Some(position_ms) = body.position_ms else {
        return Err(StatusCode::BAD_REQUEST);
    };
    put_progress(&state.pool, &media_id, position_ms, body.duration_ms)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::NO_CONTENT)
}

fn progress_write_status(err: DbError) -> StatusCode {
    match err {
        DbError::NotOfficialPageMedia(_) => StatusCode::BAD_REQUEST,
        _ => StatusCode::INTERNAL_SERVER_ERROR,
    }
}

pub async fn list_continue_watching_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Query(query): Query<ContinueWatchingQuery>,
) -> Result<Json<Vec<ContinueWatchingItemDto>>, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let max_pegi = if policy.is_admin || policy.max_pegi.is_none() {
        None
    } else {
        policy.max_pegi
    };
    let rows = list_continue_watching(&state.pool, query.limit, max_pegi)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let items = rows
        .into_iter()
        .map(|row| to_continue_watching_dto(&state, row))
        .collect();
    Ok(Json(items))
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
