use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::encode_path_segment;
use media_db::{get_movie, list_movies, MovieRecord};
use serde::Serialize;

use crate::auth::{BearerDevice, TrustedLocal};
use crate::parental::viewer_policy;
use crate::AppState;

use super::media_detail::{media_playback_detail, MediaPlaybackDetailFields};

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MovieDto {
    pub id: String,
    pub title: String,
    pub year: Option<i32>,
    pub library_id: String,
    pub poster_url: Option<String>,
}

fn to_dto(rec: MovieRecord, poster_url: Option<String>) -> MovieDto {
    MovieDto {
        id: rec.id,
        title: rec.title,
        year: rec.year,
        library_id: rec.library_id,
        poster_url,
    }
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MovieDetailDto {
    pub id: String,
    pub title: String,
    pub year: Option<i32>,
    pub library_id: String,
    pub poster_url: Option<String>,
    pub file_name: String,
    #[serde(flatten)]
    pub playback: MediaPlaybackDetailFields,
}

pub async fn get_movie_detail_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(movie_id): Path<String>,
) -> Result<Json<MovieDetailDto>, StatusCode> {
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
    let playback = media_playback_detail(&state.pool, &movie_id, trusted.is_some()).await?;
    let poster_url = state
        .posters
        .contains(&movie.id)
        .then(|| format!("/images/{}", encode_path_segment(&movie.id)));
    let file_name = playback.file_name.clone();
    Ok(Json(MovieDetailDto {
        id: movie.id,
        title: movie.title,
        year: movie.year,
        library_id: movie.library_id,
        poster_url,
        file_name,
        playback: MediaPlaybackDetailFields::from(playback),
    }))
}

pub async fn list_movies_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
) -> Result<Json<Vec<MovieDto>>, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let rows = list_movies(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(
        rows.into_iter()
            .filter(|rec| policy.allows_title(rec.pegi_age))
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
