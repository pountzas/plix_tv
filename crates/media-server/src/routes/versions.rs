use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use media_db::{
    get_episode, get_movie, list_episode_media_file_versions, list_movie_media_file_versions,
};
use serde::Serialize;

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
    Path(movie_id): Path<String>,
) -> Result<Json<Vec<MediaVersionDto>>, StatusCode> {
    if get_movie(&state.pool, &movie_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .is_none()
    {
        return Err(StatusCode::NOT_FOUND);
    }
    let rows = list_movie_media_file_versions(&state.pool, &movie_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows_to_dtos(rows)))
}

pub async fn list_episode_versions_handler(
    State(state): State<AppState>,
    Path(episode_id): Path<String>,
) -> Result<Json<Vec<MediaVersionDto>>, StatusCode> {
    if get_episode(&state.pool, &episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .is_none()
    {
        return Err(StatusCode::NOT_FOUND);
    }
    let rows = list_episode_media_file_versions(&state.pool, &episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows_to_dtos(rows)))
}
