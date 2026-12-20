//! HTTP and LAN services for the Plix media library.
#![allow(clippy::missing_errors_doc)] // Route and repository errors are mapped to HTTP status or `anyhow` upstream.

mod app;
mod artwork;
pub mod auth;
mod config;
mod db_catalog;
pub mod greek_free_tv;
mod hub;
mod mdns;
mod media_ticket;
mod pairing_guard;
mod parental;
mod poster_cache;
mod routes;
mod scan_registry;
mod server;
mod server_identity;
mod state;
mod sync;
mod thumbnail_cache;
mod tls;
mod tmdb;
mod tmdb_episodes;
mod tools;
mod transcode;
mod watch_providers;

pub use app::app;
pub use artwork::{ArtworkLookup, ArtworkSource, ProviderArtwork};
pub use config::{
    default_lan_bind_host, detect_lan_bind_ipv4, parse_greek_free_tv_refresh_secs, poster_dir_for,
    thumbnails_dir_for, updates_dir_for, ServerConfig, DEFAULT_GREEK_FREE_TV_REFRESH_SECS,
};
pub use hub::{DeviceHub, HubError};
pub use mdns::{advertise_lan, Bonjour, FakeBonjour, MdnsAdvertiser, MdnsError, ServiceInfo};
pub use poster_cache::PosterCache;
pub use routes::server::API_VERSION;
pub use routes::thumbnails::{extract_video_frame_with, is_placeholder_thumbnail_jpeg};
pub use scan_registry::LibraryScanRegistry;
pub use server::{
    connect_pool, loopback_addr, parse_lan_enabled, prepare_bind, serve, serve_with, LOOPBACK_BIND,
};
pub use server_identity::server_display_name;
pub use state::{AppState, HlsJob, PlaybackSession};
pub use thumbnail_cache::{thumbnail_cache_key, ThumbnailCache};
pub use tls::{
    cert_sha256_hex, lan_tls_paths, load_or_generate_lan_tls, rustls_client_config_pinned,
    LanTlsIdentity,
};
pub use tmdb::{api_key_from_env, TmdbClient, TmdbSeasonEpisode, TMDB_API_KEY_ENV};
pub use tmdb_episodes::sync_show_episodes_from_tmdb;
pub use tools::{bundled_dir, encoders_from_ffmpeg_list, resolve_tool};
pub use transcode::{FakeFfmpeg, Ffmpeg, FfmpegError, FfmpegSession, FfmpegStatus};
