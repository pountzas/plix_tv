use axum::routing::{get, post};
use axum::Router;

use crate::routes::{catalog, health, libraries, playback, scan, stream};
use crate::AppState;

pub fn app(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health::health))
        .route(
            "/api/libraries",
            get(libraries::list_libraries_handler).post(libraries::create_library),
        )
        .route("/api/movies", get(catalog::list_movies_handler))
        .route(
            "/api/libraries/{id}/scan",
            post(scan::scan_library_handler),
        )
        .route(
            "/api/playback/session",
            post(playback::create_playback_session),
        )
        .route("/stream/{id}", get(stream::stream_media))
        .with_state(state)
}
