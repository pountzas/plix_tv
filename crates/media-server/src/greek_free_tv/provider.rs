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
