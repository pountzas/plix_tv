use std::sync::Arc;

use super::ant1;
use super::html_fetch::{GreekFreeTvHtmlFetcher, RemoteGreekFreeTvHtmlFetcher};
use super::skai;
use super::star;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChannelCatalogEntry {
    pub channel_id: String,
    pub title: String,
    pub official_page_url: String,
    pub poster_image_id: Option<String>,
}

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum GreekFreeTvProviderError {
    #[error("channel adapter not implemented: {0}")]
    NotImplemented(String),
    #[error("failed to fetch Greek free TV catalog from {url}: {detail}")]
    FetchFailed { url: String, detail: String },
    #[error("failed to parse {channel_id} catalog: {detail}")]
    ParseFailed { channel_id: String, detail: String },
}

pub trait GreekFreeTvProvider: Send + Sync {
    fn fetch_channel_catalog(
        &self,
        channel_id: &str,
    ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError>;
}

#[allow(dead_code)] // Retained for wave 1b channels not handled by this adapter set.
pub struct StubGreekFreeTvProvider;

impl GreekFreeTvProvider for StubGreekFreeTvProvider {
    fn fetch_channel_catalog(
        &self,
        channel_id: &str,
    ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
        let _ = channel_id;
        Ok(Vec::new())
    }
}

pub struct CompositeGreekFreeTvProvider {
    fetcher: Arc<dyn GreekFreeTvHtmlFetcher>,
}

impl CompositeGreekFreeTvProvider {
    #[must_use]
    pub fn new(fetcher: Arc<dyn GreekFreeTvHtmlFetcher>) -> Self {
        Self { fetcher }
    }

    #[must_use]
    pub fn live() -> Self {
        Self::new(Arc::new(RemoteGreekFreeTvHtmlFetcher::new()))
    }
}

impl GreekFreeTvProvider for CompositeGreekFreeTvProvider {
    fn fetch_channel_catalog(
        &self,
        channel_id: &str,
    ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
        match channel_id {
            "star" => star::fetch_star_catalog(self.fetcher.as_ref()),
            "skai" => skai::fetch_skai_catalog(self.fetcher.as_ref()),
            "ant1" => ant1::fetch_ant1_catalog(self.fetcher.as_ref()),
            "mega" | "open" | "alpha" | "ertflix" => Err(GreekFreeTvProviderError::NotImplemented(
                channel_id.to_string(),
            )),
            other => Err(GreekFreeTvProviderError::NotImplemented(other.to_string())),
        }
    }
}
