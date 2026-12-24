use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::handoff;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerSelectorConfig {
    pub version: u32,
    pub channels: BTreeMap<String, PlayerSelectorChannelEntry>,
}

/// Default `document.querySelector` selector for official-page play controls (Android TV `WebView`).
pub const DEFAULT_OFFICIAL_PAGE_PLAY_SELECTOR: &str =
    r#"button[aria-label*="play" i], .play-btn, .vjs-big-play-button, [data-testid*="play"]"#;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PlayerSelectorChannelEntry {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub play_mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub android_tv_app_package: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub official_page_play_selector: Option<String>,
}

fn official_page_play_selector_for_mode(play_mode: &str) -> Option<String> {
    if play_mode == "webview" {
        Some(DEFAULT_OFFICIAL_PAGE_PLAY_SELECTOR.to_string())
    } else {
        None
    }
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
                official_page_play_selector: official_page_play_selector_for_mode(&play_mode),
                play_mode: Some(play_mode),
                android_tv_app_package,
            });
    }
    PlayerSelectorConfig {
        version: 1,
        channels,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn webview_channels_include_default_play_selector() {
        let cfg = build_player_selector_config(["mega".to_string()]);
        let entry = cfg.channels.get("mega").expect("mega channel");
        assert_eq!(entry.play_mode.as_deref(), Some("webview"));
        assert_eq!(
            entry.official_page_play_selector.as_deref(),
            Some(DEFAULT_OFFICIAL_PAGE_PLAY_SELECTOR)
        );
    }

    #[test]
    fn handoff_channels_omit_play_selector() {
        let cfg = build_player_selector_config(["ertflix".to_string()]);
        let entry = cfg.channels.get("ertflix").expect("ertflix channel");
        assert_eq!(entry.play_mode.as_deref(), Some("handoff"));
        assert!(entry.official_page_play_selector.is_none());
    }
}
