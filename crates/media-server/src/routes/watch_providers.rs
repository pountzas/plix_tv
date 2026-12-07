use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Deserialize;

use crate::watch_providers::{
    movie_watch_providers, normalize_watch_region, show_watch_providers, WatchProvidersDto,
    WatchProvidersError,
};
use crate::AppState;

#[derive(Debug, Deserialize)]
pub struct WatchProvidersQuery {
    pub region: Option<String>,
}

pub async fn get_movie_watch_providers_handler(
    State(state): State<AppState>,
    Path(movie_id): Path<String>,
    Query(query): Query<WatchProvidersQuery>,
) -> Result<Json<WatchProvidersDto>, StatusCode> {
    let region = normalize_watch_region(query.region.as_deref());
    match movie_watch_providers(&state, &movie_id, &region).await {
        Ok(dto) => Ok(Json(dto)),
        Err(WatchProvidersError::NotFound) => Err(StatusCode::NOT_FOUND),
        Err(WatchProvidersError::Internal) => Err(StatusCode::INTERNAL_SERVER_ERROR),
    }
}

pub async fn get_show_watch_providers_handler(
    State(state): State<AppState>,
    Path(show_id): Path<String>,
    Query(query): Query<WatchProvidersQuery>,
) -> Result<Json<WatchProvidersDto>, StatusCode> {
    let region = normalize_watch_region(query.region.as_deref());
    match show_watch_providers(&state, &show_id, &region).await {
        Ok(dto) => Ok(Json(dto)),
        Err(WatchProvidersError::NotFound) => Err(StatusCode::NOT_FOUND),
        Err(WatchProvidersError::Internal) => Err(StatusCode::INTERNAL_SERVER_ERROR),
    }
}
