use std::sync::Arc;
use std::sync::OnceLock;
use std::time::Duration;

use super::provider::GreekFreeTvProviderError;

pub trait GreekFreeTvHtmlFetcher: Send + Sync {
    fn fetch_text(&self, url: &str) -> Result<String, GreekFreeTvProviderError>;
}

fn shared_blocking_client() -> &'static reqwest::blocking::Client {
    static CLIENT: OnceLock<reqwest::blocking::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::blocking::Client::builder()
            .timeout(Duration::from_secs(30))
            .user_agent("PlixGreekFreeTvCatalog/1.0")
            .build()
            .unwrap_or_else(|_| reqwest::blocking::Client::new())
    })
}

#[derive(Clone, Default)]
pub struct RemoteGreekFreeTvHtmlFetcher;

impl RemoteGreekFreeTvHtmlFetcher {
    #[must_use]
    pub fn new() -> Self {
        Self
    }

    fn fetch_text_blocking(url: &str) -> Result<String, GreekFreeTvProviderError> {
        let response = shared_blocking_client().get(url).send().map_err(|err| {
            GreekFreeTvProviderError::FetchFailed {
                url: url.to_string(),
                detail: err.to_string(),
            }
        })?;
        if !response.status().is_success() {
            return Err(GreekFreeTvProviderError::FetchFailed {
                url: url.to_string(),
                detail: format!("HTTP {}", response.status()),
            });
        }
        response
            .text()
            .map_err(|err| GreekFreeTvProviderError::FetchFailed {
                url: url.to_string(),
                detail: err.to_string(),
            })
    }
}

impl GreekFreeTvHtmlFetcher for RemoteGreekFreeTvHtmlFetcher {
    fn fetch_text(&self, url: &str) -> Result<String, GreekFreeTvProviderError> {
        if tokio::runtime::Handle::try_current().is_ok() {
            return tokio::task::block_in_place(|| Self::fetch_text_blocking(url));
        }
        Self::fetch_text_blocking(url)
    }
}

/// Maps exact catalog URLs to static HTML (fixtures in CI and unit tests).
#[derive(Clone, Default)]
#[allow(dead_code)] // Constructed from integration tests in `tests/`.
pub struct MapGreekFreeTvHtmlFetcher {
    entries: Arc<std::collections::HashMap<String, String>>,
}

impl MapGreekFreeTvHtmlFetcher {
    #[must_use]
    pub fn new(entries: std::collections::HashMap<String, String>) -> Self {
        Self {
            entries: Arc::new(entries),
        }
    }
}

impl GreekFreeTvHtmlFetcher for MapGreekFreeTvHtmlFetcher {
    fn fetch_text(&self, url: &str) -> Result<String, GreekFreeTvProviderError> {
        self.entries
            .get(url)
            .cloned()
            .ok_or_else(|| GreekFreeTvProviderError::FetchFailed {
                url: url.to_string(),
                detail: "no fixture mapped for url".to_string(),
            })
    }
}
