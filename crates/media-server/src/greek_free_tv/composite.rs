use std::sync::Arc;

use async_trait::async_trait;

use super::alpha::fetch_alpha_catalog;
use super::mega::fetch_mega_catalog;
use super::open::fetch_open_catalog;
use super::provider::{ChannelCatalogEntry, GreekFreeTvProvider, GreekFreeTvProviderError};
use super::source::{production_greek_free_tv_source, GreekFreeTvSource};

pub struct CompositeGreekFreeTvProvider {
    source: Arc<dyn GreekFreeTvSource>,
}

impl CompositeGreekFreeTvProvider {
    #[must_use]
    pub fn new(source: Arc<dyn GreekFreeTvSource>) -> Self {
        Self { source }
    }
}

#[must_use]
pub fn default_greek_free_tv_provider() -> CompositeGreekFreeTvProvider {
    CompositeGreekFreeTvProvider::new(production_greek_free_tv_source())
}

#[async_trait]
impl GreekFreeTvProvider for CompositeGreekFreeTvProvider {
    async fn fetch_channel_catalog(
        &self,
        channel_id: &str,
    ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
        match channel_id {
            "mega" => fetch_mega_catalog(self.source.as_ref()).await,
            "open" => fetch_open_catalog(self.source.as_ref()).await,
            "alpha" => fetch_alpha_catalog(self.source.as_ref()).await,
            other => Err(GreekFreeTvProviderError::NotImplemented(other.to_string())),
        }
    }
}
