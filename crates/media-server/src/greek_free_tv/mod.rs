mod alpha;
pub mod ant1;
mod catalog_parse;
mod composite;
mod ertflix;
mod handoff;
pub mod html_fetch;
mod mega;
mod open;
mod player_config;
mod provider;
mod refresh;
mod region;
pub mod skai;
mod source;
pub mod star;

pub use composite::{
    default_greek_free_tv_provider, greek_free_tv_provider_with_ertflix_fixture,
    CompositeGreekFreeTvProvider,
};
pub use ertflix::{
    DeferredErtflixCatalogSource, ErtflixCatalogSource, FixtureFileErtflixCatalogSource,
};
pub use html_fetch::MapGreekFreeTvHtmlFetcher;
pub use player_config::{
    build_player_selector_config, PlayerSelectorChannelEntry, PlayerSelectorConfig,
};
pub use provider::StubGreekFreeTvProvider;
pub use provider::{ChannelCatalogEntry, GreekFreeTvProvider, GreekFreeTvProviderError};
pub use refresh::{
    refresh_all_greek_free_tv_libraries, refresh_greek_free_tv_library, spawn_periodic_refresh,
};
pub use region::{greek_catalog_visible, RegionQuery};
pub use source::{
    production_greek_free_tv_source, FixtureGreekFreeTvSource, GreekFreeTvSource,
    ReqwestGreekFreeTvSource,
};
pub use star::star_login_wall_detected;
