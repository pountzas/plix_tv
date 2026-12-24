use axum::extract::{Extension, Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use media_db::{get_movie, get_show};
use serde::Deserialize;

use crate::auth::{BearerDevice, TrustedLocal};
use crate::parental::viewer_policy;
use crate::watch_providers::{
    movie_watch_providers, show_watch_providers, WatchProvidersDto, WatchProvidersError,
};
use crate::AppState;

#[derive(Debug, Deserialize)]
pub struct WatchProvidersQuery {
    pub region: Option<String>,
}

pub async fn get_movie_watch_providers_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(movie_id): Path<String>,
    Query(query): Query<WatchProvidersQuery>,
) -> Result<Json<WatchProvidersDto>, StatusCode> {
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
    match movie_watch_providers(&state, &movie_id, query.region.as_deref()).await {
        Ok(dto) => Ok(Json(dto)),
        Err(WatchProvidersError::NotFound) => Err(StatusCode::NOT_FOUND),
        Err(WatchProvidersError::BadRequest) => Err(StatusCode::BAD_REQUEST),
        Err(WatchProvidersError::Internal) => Err(StatusCode::INTERNAL_SERVER_ERROR),
    }
}

pub async fn get_show_watch_providers_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(show_id): Path<String>,
    Query(query): Query<WatchProvidersQuery>,
) -> Result<Json<WatchProvidersDto>, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(show) = get_show(&state.pool, &show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    if !policy.allows_title(show.pegi_age) {
        return Err(StatusCode::NOT_FOUND);
    }
    match show_watch_providers(&state, &show_id, query.region.as_deref()).await {
        Ok(dto) => Ok(Json(dto)),
        Err(WatchProvidersError::NotFound) => Err(StatusCode::NOT_FOUND),
        Err(WatchProvidersError::BadRequest) => Err(StatusCode::BAD_REQUEST),
        Err(WatchProvidersError::Internal) => Err(StatusCode::INTERNAL_SERVER_ERROR),
    }
}
