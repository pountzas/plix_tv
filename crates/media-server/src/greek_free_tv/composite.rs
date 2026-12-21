use std::sync::Arc;

use async_trait::async_trait;

use super::alpha::fetch_alpha_catalog;
use super::ant1;
use super::html_fetch::{GreekFreeTvHtmlFetcher, RemoteGreekFreeTvHtmlFetcher};
use super::mega::fetch_mega_catalog;
use super::open::fetch_open_catalog;
use super::provider::{ChannelCatalogEntry, GreekFreeTvProvider, GreekFreeTvProviderError};
use super::skai;
use super::source::{production_greek_free_tv_source, GreekFreeTvSource};
use super::star;

pub struct CompositeGreekFreeTvProvider {
    source: Arc<dyn GreekFreeTvSource>,
    html_fetcher: Arc<dyn GreekFreeTvHtmlFetcher>,
}

impl CompositeGreekFreeTvProvider {
    #[must_use]
    pub fn new(
        source: Arc<dyn GreekFreeTvSource>,
        html_fetcher: Arc<dyn GreekFreeTvHtmlFetcher>,
    ) -> Self {
        Self {
            source,
            html_fetcher,
        }
    }
}

#[must_use]
pub fn default_greek_free_tv_provider() -> CompositeGreekFreeTvProvider {
    CompositeGreekFreeTvProvider::new(
        production_greek_free_tv_source(),
        Arc::new(RemoteGreekFreeTvHtmlFetcher::new()),
    )
}

async fn fetch_html_channel_catalog(
    fetcher: Arc<dyn GreekFreeTvHtmlFetcher>,
    channel_id: &str,
) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let channel_id = channel_id.to_string();
    tokio::task::spawn_blocking(move || match channel_id.as_str() {
        "star" => star::fetch_star_catalog(fetcher.as_ref()),
        "skai" => skai::fetch_skai_catalog(fetcher.as_ref()),
        "ant1" => ant1::fetch_ant1_catalog(fetcher.as_ref()),
        other => Err(GreekFreeTvProviderError::NotImplemented(other.to_string())),
    })
    .await
    .map_err(|err| GreekFreeTvProviderError::Http(err.to_string()))?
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
            "star" | "skai" | "ant1" => {
                fetch_html_channel_catalog(Arc::clone(&self.html_fetcher), channel_id).await
            }
            "ertflix" => Err(GreekFreeTvProviderError::NotImplemented(
                channel_id.to_string(),
            )),
            other => Err(GreekFreeTvProviderError::NotImplemented(other.to_string())),
        }
    }
}
