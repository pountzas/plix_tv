use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::Json;
use media_db::{
    get_episode, get_movie, get_season, get_show, list_episode_media_file_versions,
    list_movie_media_file_versions,
};
use serde::Serialize;

use crate::auth::{BearerDevice, TrustedLocal};
use crate::parental::viewer_policy;
use crate::AppState;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MediaVersionDto {
    pub id: String,
    pub label: String,
    pub height: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub edition: Option<String>,
    pub file_name: String,
}

fn file_name_from_path(path: &str) -> String {
    path.rsplit(['/', '\\'])
        .next()
        .unwrap_or_default()
        .to_string()
}

fn version_label(edition: Option<&str>, height: Option<i32>) -> String {
    if let Some(edition) = edition.filter(|e| !e.is_empty()) {
        return edition.to_string();
    }
    height.map_or_else(|| "Unknown".to_string(), |h| format!("{h}p"))
}

fn rows_to_dtos(rows: Vec<media_db::MediaFileVersionRecord>) -> Vec<MediaVersionDto> {
    rows.into_iter()
        .map(|row| MediaVersionDto {
            id: row.id,
            label: version_label(row.edition.as_deref(), row.max_height),
            height: row.max_height,
            edition: row.edition,
            file_name: file_name_from_path(&row.path),
        })
        .collect()
}

pub async fn list_movie_versions_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(movie_id): Path<String>,
) -> Result<Json<Vec<MediaVersionDto>>, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(movie) = get_movie(&state.pool, &movie_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    if !policy.allows_title(movie.pegi_age) {
        return Err(StatusCode::NOT_FOUND);
    }
    let rows = list_movie_media_file_versions(&state.pool, &movie_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows_to_dtos(rows)))
}

pub async fn list_episode_versions_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(episode_id): Path<String>,
) -> Result<Json<Vec<MediaVersionDto>>, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(episode) = get_episode(&state.pool, &episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    let season = get_season(&state.pool, &episode.season_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;
    let show = get_show(&state.pool, &season.show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;
    if !policy.allows_title(show.pegi_age) {
        return Err(StatusCode::NOT_FOUND);
    }
    let rows = list_episode_media_file_versions(&state.pool, &episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows_to_dtos(rows)))
}
