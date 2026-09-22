use axum::extract::State;
use axum::http::StatusCode;
use axum::Json;
use media_db::{list_movies, MovieRecord};
use serde::Serialize;

use crate::AppState;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MovieDto {
    pub id: String,
    pub title: String,
    pub year: Option<i32>,
    pub library_id: String,
}

fn to_dto(rec: MovieRecord) -> MovieDto {
    MovieDto {
        id: rec.id,
        title: rec.title,
        year: rec.year,
        library_id: rec.library_id,
    }
}

pub async fn list_movies_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<MovieDto>>, StatusCode> {
    let rows = list_movies(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows.into_iter().map(to_dto).collect()))
}
