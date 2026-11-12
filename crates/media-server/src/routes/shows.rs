use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::encode_path_segment;
use media_db::{get_show, list_episodes_for_show, list_shows, ShowEpisodeRecord, ShowRecord};
use serde::Serialize;

use crate::AppState;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ShowDto {
    pub id: String,
    pub title: String,
    pub library_id: String,
    pub poster_url: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct EpisodeDto {
    pub id: String,
    pub season_number: i32,
    pub episode_number: i32,
    pub title: Option<String>,
}

fn to_dto(rec: ShowRecord, poster_url: Option<String>) -> ShowDto {
    ShowDto {
        id: rec.id,
        title: rec.title,
        library_id: rec.library_id,
        poster_url,
    }
}

pub async fn list_shows_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<ShowDto>>, StatusCode> {
    let rows = list_shows(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(
        rows.into_iter()
            .map(|rec| {
                let poster_url = state
                    .posters
                    .contains(&rec.id)
                    .then(|| format!("/images/{}", encode_path_segment(&rec.id)));
                to_dto(rec, poster_url)
            })
            .collect(),
    ))
}

fn to_episode_dto(rec: ShowEpisodeRecord) -> EpisodeDto {
    EpisodeDto {
        id: rec.id,
        season_number: rec.season_number,
        episode_number: rec.episode_number,
        title: rec.title,
    }
}

pub async fn list_show_episodes_handler(
    State(state): State<AppState>,
    Path(show_id): Path<String>,
) -> Result<Json<Vec<EpisodeDto>>, StatusCode> {
    if get_show(&state.pool, &show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .is_none()
    {
        return Err(StatusCode::NOT_FOUND);
    }
    let rows = list_episodes_for_show(&state.pool, &show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows.into_iter().map(to_episode_dto).collect()))
}
