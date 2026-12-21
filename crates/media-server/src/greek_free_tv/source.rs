use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, OnceLock};
use std::time::Duration;

use async_trait::async_trait;

use super::provider::GreekFreeTvProviderError;

#[async_trait]
pub trait GreekFreeTvSource: Send + Sync {
    async fn fetch(&self, url: &str) -> Result<Vec<u8>, GreekFreeTvProviderError>;
}

fn shared_http_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}

#[derive(Debug, Clone, Copy, Default)]
pub struct ReqwestGreekFreeTvSource;

impl ReqwestGreekFreeTvSource {
    #[must_use]
    pub fn new() -> Self {
        Self
    }
}

#[async_trait]
impl GreekFreeTvSource for ReqwestGreekFreeTvSource {
    async fn fetch(&self, url: &str) -> Result<Vec<u8>, GreekFreeTvProviderError> {
        let response = shared_http_client()
            .get(url)
            .send()
            .await
            .map_err(|err| GreekFreeTvProviderError::Http(err.to_string()))?;
        if !response.status().is_success() {
            return Err(GreekFreeTvProviderError::Http(format!(
                "GET {url}: HTTP {}",
                response.status()
            )));
        }
        response
            .bytes()
            .await
            .map_err(|err| GreekFreeTvProviderError::Http(err.to_string()))
            .map(|bytes| bytes.to_vec())
    }
}

#[derive(Clone)]
pub struct FixtureGreekFreeTvSource {
    exact: HashMap<String, PathBuf>,
    prefix: HashMap<String, PathBuf>,
}

impl FixtureGreekFreeTvSource {
    #[must_use]
    pub fn new() -> Self {
        Self {
            exact: HashMap::new(),
            prefix: HashMap::new(),
        }
    }

    #[must_use]
    pub fn map_exact(mut self, url: impl Into<String>, path: impl Into<PathBuf>) -> Self {
        self.exact.insert(url.into(), path.into());
        self
    }

    #[must_use]
    pub fn map_prefix(mut self, url_prefix: impl Into<String>, path: impl Into<PathBuf>) -> Self {
        self.prefix.insert(url_prefix.into(), path.into());
        self
    }

    fn fixture_path(&self, url: &str) -> Result<PathBuf, GreekFreeTvProviderError> {
        if let Some(path) = self.exact.get(url) {
            return Ok(path.clone());
        }
        for (prefix, path) in &self.prefix {
            if url.starts_with(prefix) {
                return Ok(path.clone());
            }
        }
        Err(GreekFreeTvProviderError::Http(format!(
            "no fixture mapped for {url}"
        )))
    }
}

impl Default for FixtureGreekFreeTvSource {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl GreekFreeTvSource for FixtureGreekFreeTvSource {
    async fn fetch(&self, url: &str) -> Result<Vec<u8>, GreekFreeTvProviderError> {
        let path = self.fixture_path(url)?;
        std::fs::read(&path).map_err(|err| {
            GreekFreeTvProviderError::Http(format!("read fixture {}: {err}", path.display()))
        })
    }
}

#[must_use]
pub fn production_greek_free_tv_source() -> Arc<dyn GreekFreeTvSource> {
    Arc::new(ReqwestGreekFreeTvSource::new())
}
