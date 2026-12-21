use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::handoff;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerSelectorConfig {
    pub version: u32,
    pub channels: BTreeMap<String, PlayerSelectorChannelEntry>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PlayerSelectorChannelEntry {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub play_mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub android_tv_app_package: Option<String>,
}

pub fn build_player_selector_config(
    enabled_channel_ids: impl IntoIterator<Item = String>,
) -> PlayerSelectorConfig {
    let mut channels = BTreeMap::new();
    for channel_id in enabled_channel_ids {
        let play_mode = handoff::channel_play_mode(&channel_id).to_string();
        let android_tv_app_package =
            handoff::channel_android_tv_package(&channel_id).map(str::to_string);
        channels
            .entry(channel_id)
            .or_insert(PlayerSelectorChannelEntry {
                play_mode: Some(play_mode),
                android_tv_app_package,
            });
    }
    PlayerSelectorConfig {
        version: 1,
        channels,
    }
}
