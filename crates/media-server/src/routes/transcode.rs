use std::path::Path as FsPath;
use std::time::Duration;

use axum::body::Body;
use axum::extract::{Extension, Path, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};

use crate::auth::{BearerDevice, TrustedLocal};
use crate::parental::{playback_allowed, viewer_policy};
use crate::transcode::{Ffmpeg, FfmpegSession, FfmpegStatus};
use crate::AppState;

const PLAYLIST_WAIT: Duration = Duration::from_secs(15);
const PLAYLIST_POLL: Duration = Duration::from_millis(100);

pub async fn master_playlist(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(session_id): Path<String>,
) -> Result<Response, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let (out_dir, ffmpeg_session, media_id) = {
        let jobs = state
            .hls_jobs
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        let job = jobs.get(&session_id).ok_or(StatusCode::NOT_FOUND)?;
        (
            job.out_dir.clone(),
            job.ffmpeg_session.clone(),
            job.media_id.clone(),
        )
    };
    if !playback_allowed(&state.pool, policy, &media_id)
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?
    {
        return Err(StatusCode::NOT_FOUND);
    }
    state.note_playback_activity(&session_id);
    match wait_for_playlist(
        state.ffmpeg.as_ref(),
        &ffmpeg_session,
        &out_dir.join("master.m3u8"),
    )
    .await
    {
        PlaylistWait::Ready(bytes) => Ok((
            [(header::CONTENT_TYPE, "application/vnd.apple.mpegurl")],
            Body::from(bytes),
        )
            .into_response()),
        PlaylistWait::FfmpegExited { code } => Ok(ffmpeg_exited_response(code)),
        PlaylistWait::TimedOut => Err(StatusCode::NOT_FOUND),
        PlaylistWait::StatusFailed => {
            let still_there = state
                .hls_jobs
                .lock()
                .map_or(true, |jobs| jobs.contains_key(&session_id));
            Err(if still_there {
                StatusCode::INTERNAL_SERVER_ERROR
            } else {
                StatusCode::NOT_FOUND
            })
        }
    }
}

enum PlaylistWait {
    Ready(Vec<u8>),
    FfmpegExited { code: Option<i32> },
    TimedOut,
    StatusFailed,
}

async fn wait_for_playlist(
    ffmpeg: &dyn Ffmpeg,
    session: &FfmpegSession,
    playlist: &FsPath,
) -> PlaylistWait {
    let deadline = tokio::time::Instant::now() + PLAYLIST_WAIT;
    loop {
        if let Ok(bytes) = tokio::fs::read(playlist).await {
            return PlaylistWait::Ready(bytes);
        }
        match ffmpeg.status(session) {
            Ok(FfmpegStatus::Exited { code }) => {
                // The process can write the playlist between the miss above and this check.
                if let Ok(bytes) = tokio::fs::read(playlist).await {
                    return PlaylistWait::Ready(bytes);
                }
                return PlaylistWait::FfmpegExited { code };
            }
            Ok(FfmpegStatus::Running) => {}
            Err(_) => return PlaylistWait::StatusFailed,
        }
        if tokio::time::Instant::now() >= deadline {
            return PlaylistWait::TimedOut;
        }
        tokio::time::sleep(PLAYLIST_POLL).await;
    }
}

fn ffmpeg_exited_response(code: Option<i32>) -> Response {
    let message = match code {
        Some(code) => format!("ffmpeg exited ({code})"),
        None => "ffmpeg exited".to_string(),
    };
    (StatusCode::INTERNAL_SERVER_ERROR, message).into_response()
}

pub async fn hls_segment(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path((session_id, segment)): Path<(String, String)>,
) -> Result<Response, StatusCode> {
    if segment.contains("..") || segment.contains('/') || segment.contains('\\') {
        return Err(StatusCode::NOT_FOUND);
    }
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let (out_dir, media_id) = {
        let jobs = state
            .hls_jobs
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        jobs.get(&session_id)
            .map(|job| (job.out_dir.clone(), job.media_id.clone()))
            .ok_or(StatusCode::NOT_FOUND)?
    };
    if !playback_allowed(&state.pool, policy, &media_id)
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?
    {
        return Err(StatusCode::NOT_FOUND);
    }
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
