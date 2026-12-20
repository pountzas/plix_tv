mod ertflix;
mod handoff;
mod player_config;
mod provider;
mod refresh;
mod region;

use std::sync::Arc;

pub use player_config::{
    build_player_selector_config, PlayerSelectorChannelEntry, PlayerSelectorConfig,
};
pub use provider::{DefaultGreekFreeTvProvider, GreekFreeTvProvider, StubGreekFreeTvProvider};
pub use refresh::{refresh_greek_free_tv_library, spawn_periodic_refresh};
pub use region::{greek_catalog_visible, RegionQuery};

#[must_use]
pub fn default_greek_free_tv_provider() -> Arc<dyn GreekFreeTvProvider + Send + Sync> {
    Arc::new(DefaultGreekFreeTvProvider::new())
}
