use axum::extract::{Extension, State};
use axum::http::StatusCode;
use axum::Json;
use serde::Serialize;

use crate::auth::BearerDevice;
use crate::AppState;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaAccessResponse {
    pub ticket: String,
    pub expires_at: String,
}

pub async fn post_media_access(
    State(state): State<AppState>,
    bearer: Option<Extension<BearerDevice>>,
) -> Result<Json<MediaAccessResponse>, StatusCode> {
    let Extension(bearer) = bearer.ok_or(StatusCode::UNAUTHORIZED)?;
    let (ticket, expires_at) = state.media_tickets.issue(&bearer.id);
    Ok(Json(MediaAccessResponse { ticket, expires_at }))
}
