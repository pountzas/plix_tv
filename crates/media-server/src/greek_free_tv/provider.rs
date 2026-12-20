#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChannelCatalogEntry {
    pub channel_id: String,
    pub title: String,
    pub official_page_url: String,
    pub poster_image_id: Option<String>,
}

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
#[allow(dead_code)] // Stub adapters return Ok; channel errors appear in tests and future adapters.
pub enum GreekFreeTvProviderError {
    #[error("channel adapter not implemented: {0}")]
    NotImplemented(String),
}

pub trait GreekFreeTvProvider: Send + Sync {
    fn fetch_channel_catalog(
        &self,
        channel_id: &str,
    ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError>;
}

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

pub struct DefaultGreekFreeTvProvider;

impl DefaultGreekFreeTvProvider {
    #[must_use]
    pub const fn new() -> Self {
        Self
    }
}

impl Default for DefaultGreekFreeTvProvider {
    fn default() -> Self {
        Self::new()
    }
}

impl GreekFreeTvProvider for DefaultGreekFreeTvProvider {
    fn fetch_channel_catalog(
        &self,
        channel_id: &str,
    ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
        if channel_id == super::ertflix::CHANNEL_ID {
            super::ertflix::fetch_ertflix_catalog()
        } else {
            Ok(Vec::new())
        }
    }
}
