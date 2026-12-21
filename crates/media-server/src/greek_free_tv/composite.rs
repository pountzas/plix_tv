use std::sync::Arc;

use async_trait::async_trait;

use super::alpha::fetch_alpha_catalog;
use super::ertflix::{
    DeferredErtflixCatalogSource, ErtflixCatalogSource, CHANNEL_ID as ERTFLIX_ID,
};
use super::mega::fetch_mega_catalog;
use super::open::fetch_open_catalog;
use super::provider::{ChannelCatalogEntry, GreekFreeTvProvider, GreekFreeTvProviderError};
use super::source::{production_greek_free_tv_source, GreekFreeTvSource};

pub struct CompositeGreekFreeTvProvider {
    source: Arc<dyn GreekFreeTvSource>,
    ertflix_source: Arc<dyn ErtflixCatalogSource>,
}

impl CompositeGreekFreeTvProvider {
    #[must_use]
    pub fn new(
        source: Arc<dyn GreekFreeTvSource>,
        ertflix_source: Arc<dyn ErtflixCatalogSource>,
    ) -> Self {
        Self {
            source,
            ertflix_source,
        }
    }

    #[must_use]
    pub fn production() -> Self {
        Self::new(
            production_greek_free_tv_source(),
            Arc::new(DeferredErtflixCatalogSource),
        )
    }
}

#[must_use]
pub fn default_greek_free_tv_provider() -> Arc<dyn GreekFreeTvProvider + Send + Sync> {
    Arc::new(CompositeGreekFreeTvProvider::production())
}

/// Integration-test helper: real Mega/Open/Alpha source wiring with a fixture ERTFLIX catalog.
#[must_use]
pub fn greek_free_tv_provider_with_ertflix_fixture(
    fixture_path: impl AsRef<std::path::Path>,
) -> Arc<dyn GreekFreeTvProvider + Send + Sync> {
    Arc::new(CompositeGreekFreeTvProvider::new(
        production_greek_free_tv_source(),
        Arc::new(super::ertflix::FixtureFileErtflixCatalogSource::new(
            fixture_path.as_ref(),
        )),
    ))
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
            ERTFLIX_ID => self.ertflix_source.fetch_catalog(),
            other => Err(GreekFreeTvProviderError::NotImplemented(other.to_string())),
        }
    }
}
