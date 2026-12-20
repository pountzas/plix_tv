use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::Json;
use media_db::list_greek_free_tv_enabled_channels;
use serde::{Deserialize, Serialize};

use crate::greek_free_tv::greek_catalog_visible;
use crate::AppState;

#[derive(Debug, Deserialize)]
pub struct RegionQuery {
    #[serde(default)]
    pub region: Option<String>,
}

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
    Ok(Json(
        rows.into_iter()
            .map(|row| GreekFreeTvChannelDto {
                id: row.id,
                library_id: row.library_id,
                channel_id: row.channel_id,
                title: row.title,
                official_page_url: row.official_page_url,
                poster_image_id: row.poster_image_id,
            })
            .collect(),
    ))
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PlayerSelectorConfigDto {
    pub version: u32,
    pub channels: std::collections::BTreeMap<String, PlayerSelectorChannelEntryDto>,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct PlayerSelectorChannelEntryDto {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub play_mode: Option<String>,
}

pub async fn get_player_selector_config_handler(
    State(state): State<AppState>,
) -> Result<Json<PlayerSelectorConfigDto>, StatusCode> {
    let libraries = media_db::list_greek_free_tv_libraries(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let mut channels = std::collections::BTreeMap::new();
    for library_id in libraries {
        let enabled = list_greek_free_tv_enabled_channels(&state.pool, &library_id)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        for channel_id in enabled {
            let entry = if channel_id == "ertflix" {
                PlayerSelectorChannelEntryDto {
                    play_mode: Some("handoff".to_string()),
                }
            } else {
                PlayerSelectorChannelEntryDto {
                    play_mode: Some("webview".to_string()),
                }
            };
            channels.entry(channel_id).or_insert(entry);
        }
    }
    Ok(Json(PlayerSelectorConfigDto {
        version: 1,
        channels,
    }))
}
