use std::sync::Arc;
use std::sync::OnceLock;
use std::time::Duration;

use super::provider::GreekFreeTvProviderError;

pub trait GreekFreeTvHtmlFetcher: Send + Sync {
    fn fetch_text(&self, url: &str) -> Result<String, GreekFreeTvProviderError>;
}

fn shared_async_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .user_agent("PlixGreekFreeTvCatalog/1.0")
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}

fn shared_fetch_runtime() -> &'static tokio::runtime::Runtime {
    static RUNTIME: OnceLock<tokio::runtime::Runtime> = OnceLock::new();
    RUNTIME.get_or_init(|| {
        match tokio::runtime::Builder::new_multi_thread()
            .enable_all()
            .worker_threads(2)
            .build()
        {
            Ok(rt) => rt,
            Err(_) => match tokio::runtime::Builder::new_current_thread()
                .enable_all()
                .build()
            {
                Ok(rt) => rt,
                Err(_) => std::process::abort(),
            },
        }
    })
}

async fn fetch_text_async(url: &str) -> Result<String, GreekFreeTvProviderError> {
    let response = shared_async_client().get(url).send().await.map_err(|err| {
        GreekFreeTvProviderError::FetchFailed(format!(
            "failed to fetch Greek free TV catalog from {url}: {err}"
        ))
    })?;
    if !response.status().is_success() {
        return Err(GreekFreeTvProviderError::FetchFailed(format!(
            "failed to fetch Greek free TV catalog from {url}: HTTP {}",
            response.status()
        )));
    }
    response.text().await.map_err(|err| {
        GreekFreeTvProviderError::FetchFailed(format!(
            "failed to fetch Greek free TV catalog from {url}: {err}"
        ))
    })
}

#[derive(Clone, Default)]
pub struct RemoteGreekFreeTvHtmlFetcher;

impl RemoteGreekFreeTvHtmlFetcher {
    #[must_use]
    pub fn new() -> Self {
        Self
    }
}

impl GreekFreeTvHtmlFetcher for RemoteGreekFreeTvHtmlFetcher {
    fn fetch_text(&self, url: &str) -> Result<String, GreekFreeTvProviderError> {
        shared_fetch_runtime().block_on(fetch_text_async(url))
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
        self.entries.get(url).cloned().ok_or_else(|| {
            GreekFreeTvProviderError::FetchFailed(format!(
                "failed to fetch Greek free TV catalog from {url}: no fixture mapped for url"
            ))
        })
    }
}
