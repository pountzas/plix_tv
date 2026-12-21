#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChannelCatalogEntry {
    pub channel_id: String,
    pub title: String,
    pub official_page_url: String,
    /// Remote poster URL to fetch into [`crate::PosterCache`] during refresh.
    pub poster_source_url: Option<String>,
    pub poster_image_id: Option<String>,
}

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum GreekFreeTvProviderError {
    #[error("channel adapter not implemented: {0}")]
    NotImplemented(String),
    #[error("greek free TV HTTP: {0}")]
    Http(String),
    #[error("greek free TV parse: {0}")]
    Parse(String),
    #[error("failed to fetch Greek free TV catalog from {url}: {detail}")]
    FetchFailed { url: String, detail: String },
    #[error("failed to parse {channel_id} catalog: {detail}")]
    ParseFailed { channel_id: String, detail: String },
}

use async_trait::async_trait;

#[async_trait]
pub trait GreekFreeTvProvider: Send + Sync {
    async fn fetch_channel_catalog(
        &self,
        channel_id: &str,
    ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError>;
}

#[allow(dead_code)] // Retained for tests and channels not handled by composite routing.
pub struct StubGreekFreeTvProvider;

#[async_trait]
impl GreekFreeTvProvider for StubGreekFreeTvProvider {
    async fn fetch_channel_catalog(
        &self,
        channel_id: &str,
    ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
        let _ = channel_id;
        Ok(Vec::new())
    }
}
