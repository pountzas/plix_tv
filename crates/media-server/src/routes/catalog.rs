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
    pub poster_url: Option<String>,
}

fn encode_path_segment(id: &str) -> String {
    let mut out = String::new();
    for byte in id.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            _ => out.push_str(&format!("%{byte:02X}")),
        }
    }
    out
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

pub async fn list_movies_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<MovieDto>>, StatusCode> {
    let rows = list_movies(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(
        rows.into_iter()
            .map(|rec| {
                let poster_url = state.posters.contains(&rec.id).then(|| {
                    format!("/images/{}", encode_path_segment(&rec.id))
                });
                to_dto(rec, poster_url)
            })
            .collect(),
    ))
}
