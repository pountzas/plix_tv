use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::IntoResponse;
use axum::Json;
use media_db::{get_episode, get_next_episode};

use crate::routes::shows::{episode_progress_fields, EpisodeDto};
use crate::AppState;

pub async fn get_next_episode_handler(
    State(state): State<AppState>,
    Path(episode_id): Path<String>,
) -> Result<impl IntoResponse, StatusCode> {
    if get_episode(&state.pool, &episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .is_none()
    {
        return Err(StatusCode::NOT_FOUND);
    }
    let next = get_next_episode(&state.pool, &episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(match next {
        Some(rec) => {
            let (progress_ms, watched, duration_ms) =
                episode_progress_fields(&state.pool, &rec.id).await?;
            Json(EpisodeDto {
                id: rec.id,
                season_number: rec.season_number,
                episode_number: rec.episode_number,
                title: rec.title,
                missing: false,
                progress_ms,
                watched,
                duration_ms,
            })
            .into_response()
        }
        None => StatusCode::NO_CONTENT.into_response(),
    })
}
