use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::response::IntoResponse;
use axum::Json;
use media_db::{get_episode, get_next_episode, get_season, get_show};

use crate::auth::{BearerDevice, TrustedLocal};
use crate::parental::viewer_policy;
use crate::routes::shows::{episode_progress_fields, EpisodeDto};
use crate::AppState;

pub async fn get_next_episode_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(episode_id): Path<String>,
) -> Result<impl IntoResponse, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(episode) = get_episode(&state.pool, &episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    let Some(season) = get_season(&state.pool, &episode.season_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    let Some(show) = get_show(&state.pool, &season.show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    if !policy.allows_title(show.pegi_age) {
        return Err(StatusCode::NOT_FOUND);
    }
    let next = get_next_episode(&state.pool, &episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(match next {
        Some(rec) => {
            let fields = episode_progress_fields(&state.pool, &rec.id).await?;
            Json(EpisodeDto {
                id: rec.id,
                season_number: rec.season_number,
                episode_number: rec.episode_number,
                title: rec.title,
                missing: false,
                progress_ms: fields.progress_ms,
                progress_mode: fields.progress_mode,
                watched: fields.watched,
                duration_ms: fields.duration_ms,
            })
            .into_response()
        }
        None => StatusCode::NO_CONTENT.into_response(),
    })
}
