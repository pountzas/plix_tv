use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::Json;
use media_db::list_greek_free_tv_enabled_channels;
use serde::{Deserialize, Serialize};

use crate::greek_free_tv::{
    build_player_selector_config, greek_catalog_visible, PlayerSelectorChannelEntry,
    PlayerSelectorConfig, RegionQuery,
};
use crate::AppState;

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GreekFreeTvChannelDto {
    pub id: String,
    pub library_id: String,
    pub channel_id: String,
    pub title: String,
    pub official_page_url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub poster_image_id: Option<String>,
    pub watched: bool,
}

pub async fn list_greek_free_tv_channels_handler(
    State(state): State<AppState>,
    Query(query): Query<RegionQuery>,
) -> Result<Json<Vec<GreekFreeTvChannelDto>>, StatusCode> {
    if !greek_catalog_visible(query.region.as_deref()) {
        return Ok(Json(Vec::new()));
    }
    let rows = media_db::list_greek_free_tv_titles(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        let watched = media_db::get_playback_progress(&state.pool, &row.id)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
            .is_some_and(|p| p.watched);
        out.push(GreekFreeTvChannelDto {
            id: row.id,
            library_id: row.library_id,
            channel_id: row.channel_id,
            title: row.title,
            official_page_url: row.official_page_url,
            poster_image_id: row.poster_image_id,
            watched,
        });
    }
    Ok(Json(out))
}

pub type PlayerSelectorConfigDto = PlayerSelectorConfig;
#[allow(dead_code)] // OpenAPI / client mirrors name this DTO.
pub type PlayerSelectorChannelEntryDto = PlayerSelectorChannelEntry;

pub async fn get_player_selector_config_handler(
    State(state): State<AppState>,
) -> Result<Json<PlayerSelectorConfigDto>, StatusCode> {
    let libraries = media_db::list_greek_free_tv_libraries(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let mut enabled = Vec::new();
    for library_id in libraries {
        enabled.extend(
            list_greek_free_tv_enabled_channels(&state.pool, &library_id)
                .await
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?,
        );
    }
    Ok(Json(build_player_selector_config(enabled)))
}
