use axum::extract::State;
use axum::http::StatusCode;
use axum::Json;
use media_db::{list_albums, list_artists, list_tracks, AlbumRecord, ArtistRecord, TrackRecord};
use serde::Serialize;

use crate::AppState;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ArtistDto {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AlbumDto {
    pub id: String,
    pub artist_id: String,
    pub name: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TrackDto {
    pub id: String,
    pub library_id: String,
    pub artist_id: String,
    pub album_id: String,
    pub title: String,
    pub track_number: Option<i32>,
    pub path: String,
}

fn artist_dto(rec: ArtistRecord) -> ArtistDto {
    ArtistDto {
        id: rec.id,
        name: rec.name,
    }
}

fn album_dto(rec: AlbumRecord) -> AlbumDto {
    AlbumDto {
        id: rec.id,
        artist_id: rec.artist_id,
        name: rec.name,
    }
}

fn track_dto(rec: TrackRecord) -> TrackDto {
    TrackDto {
        id: rec.id,
        library_id: rec.library_id,
        artist_id: rec.artist_id,
        album_id: rec.album_id,
        title: rec.title,
        track_number: rec.track_number,
        path: rec.path,
    }
}

pub async fn list_artists_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<ArtistDto>>, StatusCode> {
    let rows = list_artists(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows.into_iter().map(artist_dto).collect()))
}

pub async fn list_albums_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<AlbumDto>>, StatusCode> {
    let rows = list_albums(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows.into_iter().map(album_dto).collect()))
}

pub async fn list_tracks_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<TrackDto>>, StatusCode> {
    let rows = list_tracks(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows.into_iter().map(track_dto).collect()))
}
