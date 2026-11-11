use std::path::Path;

use crate::state::HlsJob;

use axum::extract::{Path as AxumPath, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::{
    decide, decide_direct_play, ClientCapabilities, DeviceEvent, DeviceKind, PlaybackMode,
    PlaybackPlan,
};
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
    #[serde(rename = "videoEncoder", skip_serializing_if = "Option::is_none")]
    pub video_encoder: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PlaybackModeDto {
    DirectPlay,
    Remux,
    Transcode,
    Unavailable,
}

impl From<PlaybackPlan> for PlaybackSessionResponse {
    fn from(plan: PlaybackPlan) -> Self {
        let mode = match plan.mode {
            PlaybackMode::DirectPlay => PlaybackModeDto::DirectPlay,
            PlaybackMode::Remux => PlaybackModeDto::Remux,
            PlaybackMode::Transcode => PlaybackModeDto::Transcode,
            PlaybackMode::Unavailable => PlaybackModeDto::Unavailable,
        };
        Self {
            mode,
            url: plan.url_path,
            reason: plan.reason,
            session_id: None,
            video_encoder: plan.video_encoder,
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
    let capabilities = body.client_capabilities;
    if let Some(device_id) = body.target_device_id.as_deref() {
        let device = get_device(&state.pool, device_id)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
            .ok_or(StatusCode::NOT_FOUND)?;
        if device.kind != DeviceKind::Tv {
            return Err(StatusCode::BAD_REQUEST);
        }
    }
    let mut plan = resolve_playback_plan(&state, &body.media_id, capabilities.as_ref()).await?;
    let session_id = Uuid::new_v4().to_string();
    if matches!(plan.mode, PlaybackMode::Transcode | PlaybackMode::Remux) {
        if plan.url_path.is_none() {
            plan.url_path = Some(format!("/transcode/{session_id}/master.m3u8"));
        }
        start_hls_for_session(
            &state,
            &body.media_id,
            &session_id,
            plan.mode.clone(),
            plan.video_encoder.clone(),
        )
        .await?;
    }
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

pub async fn delete_playback_session(
    State(state): State<AppState>,
    AxumPath(session_id): AxumPath<String>,
) -> Result<StatusCode, StatusCode> {
    let known = state
        .sessions
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .contains_key(&session_id);
    if !known {
        return Err(StatusCode::NOT_FOUND);
    }
    let job = state
        .hls_jobs
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .remove(&session_id);
    if let Some(job) = job {
        let out_dir = job.out_dir.clone();
        let ffmpeg = state.ffmpeg.clone();
        tokio::task::spawn_blocking(move || ffmpeg.stop(job.ffmpeg_session))
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        let _ = tokio::fs::remove_dir_all(&out_dir).await;
    }
    state
        .sessions
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .remove(&session_id);
    Ok(StatusCode::NO_CONTENT)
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

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ClientCapabilitiesDto {
    #[serde(default)]
    video: Vec<String>,
    #[serde(default)]
    audio: Vec<String>,
    #[serde(default)]
    containers: Vec<String>,
    #[serde(default)]
    max_width: Option<u32>,
    #[serde(default)]
    hdr: Vec<String>,
    #[serde(default)]
    hw_accel: Option<String>,
}

impl From<ClientCapabilitiesDto> for ClientCapabilities {
    fn from(dto: ClientCapabilitiesDto) -> Self {
        Self {
            video: dto.video,
            audio: dto.audio,
            containers: dto.containers,
            max_width: dto.max_width,
            hdr: dto.hdr,
            hw_accel: media_core::HwAccel::from_client_value(dto.hw_accel.as_deref()),
        }
    }
}

async fn start_hls_for_session(
    state: &AppState,
    media_id: &str,
    session_id: &str,
    mode: PlaybackMode,
    video_encoder: Option<String>,
) -> Result<(), StatusCode> {
    let row = sqlx::query("SELECT path FROM media_files WHERE id = ?")
        .bind(media_id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(row) = row else {
        return Err(StatusCode::NOT_FOUND);
    };
    let path: String = row
        .try_get("path")
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let out_dir = std::env::temp_dir().join(format!("plix-hls-{session_id}"));
    tokio::fs::create_dir_all(&out_dir)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let ffmpeg = state.ffmpeg.clone();
    let input = path.clone();
    let out_for_start = out_dir.clone();
    let ffmpeg_session = tokio::task::spawn_blocking(move || {
        let hw_accel = match video_encoder.as_deref() {
            Some("h264_nvenc") => media_core::HwAccel::Nvenc,
            Some("h264_qsv") => media_core::HwAccel::Qsv,
            _ => media_core::HwAccel::None,
        };
        ffmpeg.start_hls(mode, Path::new(&input), &out_for_start, hw_accel)
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    state
        .hls_jobs
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .insert(
            session_id.to_string(),
            HlsJob {
                out_dir,
                ffmpeg_session,
            },
        );
    Ok(())
}

async fn resolve_playback_plan(
    state: &AppState,
    media_id: &str,
    capabilities: Option<&Value>,
) -> Result<PlaybackPlan, StatusCode> {
    let caps = match capabilities {
        None => None,
        Some(value) => Some(ClientCapabilities::from(
            serde_json::from_value::<ClientCapabilitiesDto>(value.clone())
                .map_err(|_| StatusCode::BAD_REQUEST)?,
        )),
    };

    let row = sqlx::query("SELECT path FROM media_files WHERE id = ?")
        .bind(media_id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let existing_path = match row {
        Some(row) => {
            let path: String = row
                .try_get("path")
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            let exists = tokio::task::spawn_blocking({
                let path = path.clone();
                move || Path::new(&path).is_file()
            })
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            if exists {
                Some(path)
            } else {
                None
            }
        }
        None => None,
    };

    let Some(caps) = caps else {
        return Ok(decide_direct_play(existing_path.is_some(), media_id));
    };
    let Some(path) = existing_path else {
        return Ok(decide_direct_play(false, media_id));
    };

    let probe = state.probe.clone();
    let probed = match tokio::task::spawn_blocking(move || probe.probe(Path::new(&path)))
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    {
        Ok(probed) => probed,
        Err(_) => return Ok(decide_direct_play(true, media_id)),
    };

    Ok(decide(&probed, &caps, media_id))
}
