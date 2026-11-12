mod app;
mod auth;
mod config;
mod db_catalog;
mod hub;
mod mdns;
mod poster_cache;
mod routes;
mod server;
mod state;
mod tools;
mod transcode;

pub use app::app;
pub use config::ServerConfig;
pub use server::{
    connect_pool, loopback_addr, parse_lan_enabled, prepare_bind, serve, serve_with, LOOPBACK_BIND,
};
pub use tools::{bundled_dir, encoders_from_ffmpeg_list, resolve_tool};
pub use hub::{DeviceHub, HubError};
pub use mdns::{advertise_lan, Bonjour, FakeBonjour, MdnsAdvertiser, MdnsError, ServiceInfo};
pub use poster_cache::PosterCache;
pub use state::{AppState, HlsJob, PlaybackSession};
pub use transcode::{FakeFfmpeg, Ffmpeg, FfmpegError, FfmpegSession, FfmpegStatus};
