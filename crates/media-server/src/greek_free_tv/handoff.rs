//! Official-app hand-off metadata shared with watch-provider launch maps.

use std::sync::OnceLock;

use serde::Deserialize;
use serde_json::Value;

const WATCH_PROVIDERS_JSON: &str =
    include_str!("../../../../packages/watch-providers/providers.v1.json");

static PROVIDERS: OnceLock<Value> = OnceLock::new();
static ERTFLIX_ANDROID_TV_PACKAGE: OnceLock<String> = OnceLock::new();

fn watch_providers() -> &'static Value {
    PROVIDERS.get_or_init(|| match serde_json::from_str(WATCH_PROVIDERS_JSON) {
        Ok(value) => value,
        Err(_) => Value::Null,
    })
}

#[derive(Debug, Deserialize)]
struct ProviderPackages {
    tv: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WatchProviderEntry {
    name: String,
    packages: Option<ProviderPackages>,
}

fn parse_ertflix_tv_package() -> Option<String> {
    let root = watch_providers();
    if let Some(map) = root.get("providers").and_then(Value::as_object) {
        for entry in map.values() {
            let Ok(parsed) = serde_json::from_value::<WatchProviderEntry>(entry.clone()) else {
                continue;
            };
            if parsed.name == "ERTFLIX" {
                return parsed.packages.and_then(|p| p.tv);
            }
        }
    }
    if let Some(pending) = root.get("pendingProviders").and_then(Value::as_array) {
        for entry in pending {
            let Ok(parsed) = serde_json::from_value::<WatchProviderEntry>(entry.clone()) else {
                continue;
            };
            if parsed.name == "ERTFLIX" {
                return parsed.packages.and_then(|p| p.tv);
            }
        }
    }
    None
}

/// Android TV package for the official ERTFLIX app (`#163` / `providers.v1.json`).
pub fn ertflix_android_tv_package() -> &'static str {
    ERTFLIX_ANDROID_TV_PACKAGE
        .get_or_init(|| parse_ertflix_tv_package().unwrap_or_else(|| "com.ertflix.app".to_string()))
        .as_str()
}

pub fn channel_play_mode(channel_id: &str) -> &'static str {
    if channel_id == "ertflix" {
        "handoff"
    } else {
        "webview"
    }
}

pub fn channel_android_tv_package(channel_id: &str) -> Option<&'static str> {
    if channel_id == "ertflix" {
        Some(ertflix_android_tv_package())
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ertflix_package_matches_watch_providers_json() {
        assert_eq!(
            parse_ertflix_tv_package().as_deref(),
            Some("com.ertflix.app")
        );
        assert_eq!(ertflix_android_tv_package(), "com.ertflix.app");
    }

    #[test]
    fn ertflix_play_mode_is_handoff_not_webview() {
        assert_eq!(channel_play_mode("ertflix"), "handoff");
        assert_eq!(channel_play_mode("mega"), "webview");
    }
}
