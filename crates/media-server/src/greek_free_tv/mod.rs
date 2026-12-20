mod ertflix;
mod handoff;
mod player_config;
mod provider;
mod refresh;
mod region;

use std::sync::Arc;

pub use ertflix::FixtureFileErtflixCatalogSource;
pub use player_config::{
    build_player_selector_config, PlayerSelectorChannelEntry, PlayerSelectorConfig,
};
pub use provider::{
    DefaultGreekFreeTvProvider, GreekFreeTvProvider, GreekFreeTvProviderError,
    StubGreekFreeTvProvider,
};
pub use refresh::{
    refresh_all_greek_free_tv_libraries, refresh_greek_free_tv_library, spawn_periodic_refresh,
};
pub use region::{greek_catalog_visible, RegionQuery};

#[must_use]
pub fn default_greek_free_tv_provider() -> Arc<dyn GreekFreeTvProvider + Send + Sync> {
    Arc::new(DefaultGreekFreeTvProvider::default())
}

/// Builds the default provider with catalog rows read from a fixture JSON file (integration tests).
#[must_use]
pub fn greek_free_tv_provider_with_ertflix_fixture(
    fixture_path: impl AsRef<std::path::Path>,
) -> Arc<dyn GreekFreeTvProvider + Send + Sync> {
    Arc::new(DefaultGreekFreeTvProvider::new(Arc::new(
        FixtureFileErtflixCatalogSource::new(fixture_path.as_ref()),
    )))
}
