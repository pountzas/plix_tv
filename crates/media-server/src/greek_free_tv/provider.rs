#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChannelCatalogEntry {
    pub channel_id: String,
    pub title: String,
    pub official_page_url: String,
    pub poster_image_id: Option<String>,
}

pub trait GreekFreeTvProvider: Send + Sync {
    fn fetch_channel_catalog(&self, channel_id: &str) -> Vec<ChannelCatalogEntry>;
}

pub struct StubGreekFreeTvProvider;

impl GreekFreeTvProvider for StubGreekFreeTvProvider {
    fn fetch_channel_catalog(&self, channel_id: &str) -> Vec<ChannelCatalogEntry> {
        let _ = channel_id;
        Vec::new()
    }
}
