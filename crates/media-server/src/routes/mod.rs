// Axum handlers take extractors by value; Clippy's `needless_pass_by_value` does not apply here.
#![allow(clippy::needless_pass_by_value)]

mod capabilities;
pub mod catalog;
pub mod episodes;
pub mod events;
pub mod greek_free_tv;
pub mod health;
pub mod images;
pub mod libraries;
pub mod media_access;
pub mod media_detail;
pub mod media_path;
pub mod memories;
pub mod music;
pub mod pairing;
pub mod playback;
pub mod progress;
pub mod scan;
pub mod server;
pub mod shows;
pub mod stream;
pub mod thumbnails;
pub mod transcode;
pub mod updates;
pub mod versions;
pub mod watch_providers;
