use std::path::Path;
use std::time::{Duration, Instant};

use crate::state::{HlsJob, PlaybackSession};

use axum::extract::{Extension, Path as AxumPath, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::{
    decide, decide_direct_play, ClientCapabilities, DeviceEvent, DeviceKind, PlaybackMode,
    PlaybackPlan,
};
use media_db::{episode_has_visible_media_file, episode_media_file_exists_visible, get_device};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

use super::media_path::resolve_media_path;

use crate::auth::{BearerDevice, TrustedLocal};
use crate::parental::{playback_allowed, viewer_policy};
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
    #[serde(rename = "videoHeight", skip_serializing_if = "Option::is_none")]
    pub video_height: Option<u32>,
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
            video_height: plan.video_height,
        }
    }
}

#[derive(Debug, Deserialize, Copy, Clone)]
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

fn to_device_event(command: PlaybackCommand, session_id: &str) -> DeviceEvent {
    match command {
        PlaybackCommand::Pause => DeviceEvent::Pause,
        PlaybackCommand::Resume => DeviceEvent::Resume,
        PlaybackCommand::Seek { position_ms } => DeviceEvent::Seek { position_ms },
        PlaybackCommand::Stop => DeviceEvent::Stop {
            session_id: session_id.to_string(),
        },
    }
}

#[allow(clippy::too_many_lines)]
pub async fn create_playback_session(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Json(body): Json<PlaybackSessionRequest>,
) -> Result<Json<PlaybackSessionResponse>, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    if !playback_allowed(&state.pool, policy, &body.media_id)
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?
    {
        return Err(StatusCode::NOT_FOUND);
    }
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
    match body.media_kind {
        MediaKindDto::Episode => {
            let episode_ok = episode_has_visible_media_file(&state.pool, &body.media_id)
                .await
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            let file_ok = episode_media_file_exists_visible(&state.pool, &body.media_id)
                .await
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            if !episode_ok && !file_ok {
                return Err(StatusCode::NOT_FOUND);
            }
        }
        MediaKindDto::Movie => {
            if resolve_media_path(&state.pool, &body.media_id)
                .await?
                .is_none()
            {
                return Err(StatusCode::NOT_FOUND);
            }
        }
    }
    let ResolvedPlayback {
        mut plan,
        source_path,
        stream_media_id,
    } = resolve_playback_plan(&state, &body.media_id, capabilities.as_ref()).await?;
    let target = body.target_device_id.clone();
    // 503 matches playback_command: the TV is paired, but no event stream is
    // subscribed, so the cast cannot start. Do not record a session.
    if let Some(device_id) = target.as_deref() {
        if !state.hub.is_connected(device_id) {
            return Err(StatusCode::SERVICE_UNAVAILABLE);
        }
    }
    let session_id = Uuid::new_v4().to_string();
    if matches!(plan.mode, PlaybackMode::Transcode | PlaybackMode::Remux) {
        if plan.url_path.is_none() {
            plan.url_path = Some(format!("/transcode/{session_id}/master.m3u8"));
        }
        let Some(path) = source_path.as_deref() else {
            return Err(StatusCode::NOT_FOUND);
        };
        start_hls_for_session(
            &state,
            path,
            &stream_media_id,
            &session_id,
            plan.mode.clone(),
            plan.hw_accel,
        )
        .await?;
    }
    if let (Some(device_id), Some(url)) = (target.as_deref(), plan.url_path.as_deref()) {
        if state
            .hub
            .send(
                device_id,
                DeviceEvent::Play {
                    session_id: session_id.clone(),
                    url: url.to_string(),
                    start_position_ms: 0,
                },
            )
            .await
            .is_err()
        {
            // Play already failed. A stop error must not turn this into 500.
            let _ = stop_hls_job(&state, &session_id).await;
            return Err(StatusCode::SERVICE_UNAVAILABLE);
        }
        // Store the new session in the same lock that drops the old ones,
        // before awaiting ffmpeg. Otherwise an idle sweep can send Stop
        // after this Play.
        let superseded = replace_tv_sessions(&state, device_id, &session_id)?;
        for id in superseded {
            let _ = stop_hls_job(&state, &id).await;
        }
    } else {
        state
            .sessions
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
            .insert(
                session_id.clone(),
                PlaybackSession {
                    target_device_id: target,
                    last_activity: Instant::now(),
                },
            );
    }
    let mut response = PlaybackSessionResponse::from(plan);
    response.session_id = Some(session_id);
    Ok(Json(response))
}

pub async fn delete_playback_session(
    State(state): State<AppState>,
    AxumPath(session_id): AxumPath<String>,
) -> Result<StatusCode, StatusCode> {
    let target = {
        let sessions = state
            .sessions
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        match sessions.get(&session_id) {
            None => return Err(StatusCode::NOT_FOUND),
            Some(session) => session.target_device_id.clone(),
        }
    };
    if let Some(device_id) = target.as_deref() {
        // The TV may already be gone. Cleanup still has to finish.
        let _ = state
            .hub
            .send(
                device_id,
                DeviceEvent::Stop {
                    session_id: session_id.clone(),
                },
            )
            .await;
    }
    stop_hls_job(&state, &session_id).await?;
    state
        .sessions
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .remove(&session_id);
    state
        .session_positions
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
            Some(session) => session.target_device_id.clone(),
        }
    };
    let Some(device_id) = target else {
        return Err(StatusCode::BAD_REQUEST);
    };
    state.note_playback_activity(&session_id);
    state
        .hub
        .send(&device_id, to_device_event(command, &session_id))
        .await
        .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
    Ok(StatusCode::NO_CONTENT)
}

pub(crate) fn spawn_idle_sweeper(state: AppState) {
    let interval = sweep_interval(state.session_idle_timeout);
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(interval);
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            ticker.tick().await;
            expire_idle_sessions(&state).await;
        }
    });
}

fn sweep_interval(idle: Duration) -> Duration {
    const MIN_SWEEP: Duration = Duration::from_millis(10);
    const MAX_SWEEP: Duration = Duration::from_mins(1);
    let candidate = idle / 10;
    if candidate < MIN_SWEEP {
        MIN_SWEEP
    } else if candidate > MAX_SWEEP {
        MAX_SWEEP
    } else {
        candidate
    }
}

fn replace_tv_sessions(
    state: &AppState,
    device_id: &str,
    session_id: &str,
) -> Result<Vec<String>, StatusCode> {
    let mut sessions = state
        .sessions
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let superseded: Vec<String> = sessions
        .iter()
        .filter(|(id, session)| {
            id.as_str() != session_id && session.target_device_id.as_deref() == Some(device_id)
        })
        .map(|(id, _)| id.clone())
        .collect();
    for id in &superseded {
        sessions.remove(id);
    }
    sessions.insert(
        session_id.to_string(),
        PlaybackSession {
            target_device_id: Some(device_id.to_string()),
            last_activity: Instant::now(),
        },
    );
    Ok(superseded)
}

fn keep_connected_direct_play(
    state: &AppState,
    session: &PlaybackSession,
    has_hls_job: bool,
) -> bool {
    if has_hls_job {
        return false;
    }
    // /stream does not touch last_activity, so a direct-play cast would look
    // idle for the whole movie. Keep it while the TV is still subscribed.
    match session.target_device_id.as_deref() {
        Some(device_id) => state.hub.is_connected(device_id),
        None => false,
    }
}

async fn expire_idle_sessions(state: &AppState) {
    let timeout = state.session_idle_timeout;
    let expired = {
        let Ok(sessions) = state.sessions.lock() else {
            return;
        };
        let Ok(jobs) = state.hls_jobs.lock() else {
            return;
        };
        sessions
            .iter()
            .filter(|(id, session)| {
                session.last_activity.elapsed() >= timeout
                    && !keep_connected_direct_play(state, session, jobs.contains_key(*id))
            })
            .map(|(id, session)| (id.clone(), session.target_device_id.clone()))
            .collect::<Vec<_>>()
    };
    for (session_id, target) in expired {
        let removed = {
            let Ok(mut sessions) = state.sessions.lock() else {
                return;
            };
            let Ok(jobs) = state.hls_jobs.lock() else {
                return;
            };
            match sessions.get(&session_id) {
                Some(session)
                    if session.last_activity.elapsed() >= timeout
                        && !keep_connected_direct_play(
                            state,
                            session,
                            jobs.contains_key(&session_id),
                        ) =>
                {
                    sessions.remove(&session_id);
                    true
                }
                _ => false,
            }
        };
        if !removed {
            continue;
        }
        // Finish ffmpeg and the temp dir before deciding on Stop. A newer
        // cast may have taken this TV while stop was in flight.
        let cleaned = stop_hls_job(state, &session_id).await;
        if let Some(device_id) = target {
            let replaced = {
                let Ok(sessions) = state.sessions.lock() else {
                    let _ = cleaned;
                    return;
                };
                sessions
                    .values()
                    .any(|session| session.target_device_id.as_deref() == Some(device_id.as_str()))
            };
            if !replaced {
                let _ = state
                    .hub
                    .send(
                        &device_id,
                        DeviceEvent::Stop {
                            session_id: session_id.clone(),
                        },
                    )
                    .await;
            }
        }
        let _ = cleaned;
    }

    // Drop an HLS job that no longer has a session once it has been idle
    // for the same timeout.
    let orphans = {
        let Ok(sessions) = state.sessions.lock() else {
            return;
        };
        let Ok(jobs) = state.hls_jobs.lock() else {
            return;
        };
        jobs.iter()
            .filter(|(id, job)| {
                !sessions.contains_key(*id) && job.last_activity.elapsed() >= timeout
            })
            .map(|(id, _)| id.clone())
            .collect::<Vec<_>>()
    };
    for session_id in orphans {
        let _ = stop_hls_job(state, &session_id).await;
    }
}

async fn stop_hls_job(state: &AppState, session_id: &str) -> Result<(), StatusCode> {
    let job = state
        .hls_jobs
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .remove(session_id);
    if let Some(job) = job {
        let out_dir = job.out_dir.clone();
        let ffmpeg = state.ffmpeg.clone();
        let stop_result =
            tokio::task::spawn_blocking(move || ffmpeg.stop(job.ffmpeg_session)).await;
        let _ = tokio::fs::remove_dir_all(&out_dir).await;
        stop_result
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }
    Ok(())
}

async fn start_hls_for_session(
    state: &AppState,
    source_path: &str,
    stream_media_id: &str,
    session_id: &str,
    mode: PlaybackMode,
    hw_accel: media_core::HwAccel,
) -> Result<(), StatusCode> {
    let path = source_path.to_string();
    let out_dir = std::env::temp_dir().join(format!("plix-hls-{session_id}"));
    tokio::fs::create_dir_all(&out_dir)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let ffmpeg = state.ffmpeg.clone();
    let input = path.clone();
    let out_for_start = out_dir.clone();
    let ffmpeg_session = tokio::task::spawn_blocking(move || {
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
                media_id: stream_media_id.to_string(),
                last_activity: Instant::now(),
            },
        );
    Ok(())
}

struct ResolvedPlayback {
    plan: PlaybackPlan,
    /// Disk path for the resolved media file (HLS input).
    source_path: Option<String>,
    /// `media_files.id` used in `/stream/{id}` and parental checks for transcode.
    stream_media_id: String,
}

async fn resolve_playback_plan(
    state: &AppState,
    media_id: &str,
    capabilities: Option<&Value>,
) -> Result<ResolvedPlayback, StatusCode> {
    let caps = match capabilities {
        None => None,
        Some(value) => Some(ClientCapabilities::from(
            serde_json::from_value::<super::capabilities::ClientCapabilitiesBody>(value.clone())
                .map_err(|_| StatusCode::BAD_REQUEST)?,
        )),
    };

    let caps_for_path = caps.as_ref();
    let playable =
        match super::media_path::resolve_playable_media(&state.pool, media_id, caps_for_path)
            .await?
        {
            Some(playable) => {
                let exists = tokio::task::spawn_blocking({
                    let path = playable.path.clone();
                    move || Path::new(&path).is_file()
                })
                .await
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
                if exists {
                    Some(playable)
                } else {
                    None
                }
            }
            None => None,
        };

    let stream_media_id = playable
        .as_ref()
        .map_or_else(|| media_id.to_string(), |p| p.file_id.clone());
    let source_path = playable.as_ref().map(|p| p.path.clone());

    let Some(mut caps) = caps else {
        return Ok(ResolvedPlayback {
            plan: decide_direct_play(playable.is_some(), &stream_media_id),
            source_path,
            stream_media_id,
        });
    };
    let Some(playable) = playable else {
        return Ok(ResolvedPlayback {
            plan: decide_direct_play(false, &stream_media_id),
            source_path: None,
            stream_media_id,
        });
    };

    let probe = state.probe.clone();
    let path = playable.path.clone();
    let probed = match tokio::task::spawn_blocking(move || probe.probe(Path::new(&path))).await {
        Ok(Ok(probed)) => probed,
        Ok(Err(_)) => {
            return Ok(ResolvedPlayback {
                plan: decide_direct_play(true, &playable.file_id),
                source_path: Some(playable.path.clone()),
                stream_media_id: playable.file_id,
            });
        }
        Err(_) => return Err(StatusCode::INTERNAL_SERVER_ERROR),
    };

    caps.hw_accel = state.hw_accel;
    let file_id = playable.file_id.clone();
    Ok(ResolvedPlayback {
        plan: decide(&probed, &caps, &file_id),
        source_path: Some(playable.path),
        stream_media_id: file_id,
    })
}
