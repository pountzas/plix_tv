use std::path::Path;

use axum::extract::State;
use axum::http::StatusCode;
use axum::Json;
use media_core::{decide_direct_play, PlaybackMode, PlaybackPlan};
use serde::{Deserialize, Serialize};
use sqlx::Row;

use crate::AppState;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaybackSessionRequest {
    pub media_id: String,
    pub media_kind: MediaKindDto,
}

#[derive(Debug, Deserialize, PartialEq, Eq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum MediaKindDto {
    Movie,
    Episode,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PlaybackSessionResponse {
    pub mode: PlaybackModeDto,
    pub url: Option<String>,
    pub reason: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PlaybackModeDto {
    DirectPlay,
    Unavailable,
}

impl From<PlaybackPlan> for PlaybackSessionResponse {
    fn from(plan: PlaybackPlan) -> Self {
        let mode = match plan.mode {
            PlaybackMode::DirectPlay => PlaybackModeDto::DirectPlay,
            PlaybackMode::Unavailable => PlaybackModeDto::Unavailable,
        };
        Self {
            mode,
            url: plan.url_path,
            reason: plan.reason,
        }
    }
}

pub async fn create_playback_session(
    State(state): State<AppState>,
    Json(body): Json<PlaybackSessionRequest>,
) -> Result<Json<PlaybackSessionResponse>, StatusCode> {
    let _kind = body.media_kind;
    let plan = resolve_playback_plan(&state, &body.media_id).await?;
    Ok(Json(plan.into()))
}

async fn resolve_playback_plan(
    state: &AppState,
    media_id: &str,
) -> Result<PlaybackPlan, StatusCode> {
    let row = sqlx::query("SELECT path FROM media_files WHERE id = ?")
        .bind(media_id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let file_exists = match row {
        Some(row) => {
            let path: String = row
                .try_get("path")
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            tokio::task::spawn_blocking(move || Path::new(&path).is_file())
                .await
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        }
        None => false,
    };

    Ok(decide_direct_play(file_exists, media_id))
}
