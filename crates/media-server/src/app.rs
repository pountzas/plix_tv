use axum::routing::get;
use axum::Router;

use crate::routes::{catalog, health, libraries};
use crate::AppState;

pub fn app(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health::health))
        .route(
            "/api/libraries",
            get(libraries::list_libraries_handler).post(libraries::create_library),
        )
        .route("/api/movies", get(catalog::list_movies_handler))
        .with_state(state)
}
