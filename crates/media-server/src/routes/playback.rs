use std::path::Path;

use axum::extract::{Path as AxumPath, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::{decide_direct_play, DeviceEvent, DeviceKind, PlaybackMode, PlaybackPlan};
use media_db::get_device;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::Row;
use uuid::Uuid;

use crate::AppState;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaybackSessionRequest {
    pub media_id: String,
    pub media_kind: MediaKindDto,
    #[serde(default)]
    pub target_device_id: Option<String>,
    #[serde(default)]
    pub client_capabilities: Option<Value>,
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
    /// Present for every created session. Local sessions have no TV target;
    /// commanding them returns 400. Omitted only if unset.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub session_id: Option<String>,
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
            session_id: None,
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type")]
pub enum PlaybackCommand {
    Pause,
    Resume,
    Seek {
        #[serde(rename = "positionMs")]
        position_ms: u64,
    },
    Stop,
}

impl From<PlaybackCommand> for DeviceEvent {
    fn from(command: PlaybackCommand) -> Self {
        match command {
            PlaybackCommand::Pause => DeviceEvent::Pause,
            PlaybackCommand::Resume => DeviceEvent::Resume,
            PlaybackCommand::Seek { position_ms } => DeviceEvent::Seek { position_ms },
            PlaybackCommand::Stop => DeviceEvent::Stop,
        }
    }
}

pub async fn create_playback_session(
    State(state): State<AppState>,
    Json(body): Json<PlaybackSessionRequest>,
) -> Result<Json<PlaybackSessionResponse>, StatusCode> {
    let _kind = body.media_kind;
    let _capabilities = body.client_capabilities;
    if let Some(device_id) = body.target_device_id.as_deref() {
        let device = get_device(&state.pool, device_id)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
            .ok_or(StatusCode::NOT_FOUND)?;
        if device.kind != DeviceKind::Tv {
            return Err(StatusCode::BAD_REQUEST);
        }
    }
    let plan = resolve_playback_plan(&state, &body.media_id).await?;
    let session_id = Uuid::new_v4().to_string();
    let target = body.target_device_id.clone();
    if let (Some(device_id), Some(url)) = (target.as_deref(), plan.url_path.as_deref()) {
        let _ = state
            .hub
            .send(
                device_id,
                DeviceEvent::Play {
                    session_id: session_id.clone(),
                    url: url.to_string(),
                    start_position_ms: 0,
                },
            )
            .await;
    }
    state
        .sessions
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .insert(session_id.clone(), target);
    let mut response = PlaybackSessionResponse::from(plan);
    response.session_id = Some(session_id);
    Ok(Json(response))
}

pub async fn playback_command(
    State(state): State<AppState>,
    AxumPath(session_id): AxumPath<String>,
    Json(command): Json<PlaybackCommand>,
) -> Result<StatusCode, StatusCode> {
    let target = {
        let sessions = state
            .sessions
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        match sessions.get(&session_id) {
            None => return Err(StatusCode::NOT_FOUND),
            Some(target) => target.clone(),
        }
    };
    let Some(device_id) = target else {
        return Err(StatusCode::BAD_REQUEST);
    };
    state
        .hub
        .send(&device_id, DeviceEvent::from(command))
        .await
        .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
    Ok(StatusCode::NO_CONTENT)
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
