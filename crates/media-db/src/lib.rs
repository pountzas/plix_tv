//! `SQLite` repositories for libraries and catalog.
#![allow(clippy::missing_errors_doc)] // Repository methods return `DbError`; repeating `# Errors` on every wrapper adds noise.

pub mod catalog;
pub mod devices;
pub mod error;
pub mod greek_free_tv;
pub mod libraries;
pub mod library_scans;
pub mod media_files;
pub mod media_info;
pub mod memories;
pub mod music;
pub mod progress;
pub mod watch_providers;

pub use catalog::{
    episode_has_media_file, episode_has_visible_media_file, get_episode, get_movie,
    get_next_episode, get_season, get_show, get_show_in_library, list_all_show_aggregate_counts,
    list_episodes_for_show, list_movies, list_movies_for_library,
    list_season_episode_counts_for_show, list_shows, list_shows_for_library,
    pegi_for_playback_media_id, set_movie_pegi_age, set_movie_tmdb_id_if_null, set_show_pegi_age,
    set_show_tmdb_id_if_null, upsert_media_file, upsert_movie, upsert_show_tree,
    upsert_tmdb_episode_placeholder, EpisodeRecord, MediaFileRecord, MovieRecord,
    SeasonEpisodeCount, SeasonRecord, ShowAggregateCounts, ShowEpisodeRecord, ShowRecord,
};
pub use devices::{
    delete_device, find_device_by_token_hash, get_device, insert_device, list_devices,
    set_device_admin, set_device_capabilities, set_device_last_seen_at, set_device_max_pegi,
    DeviceRecord, SetMaxPegiOutcome,
};
pub use error::DbError;
pub use greek_free_tv::{
    delete_greek_free_tv_titles_for_library, delete_greek_free_tv_titles_for_library_channel,
    delete_greek_free_tv_titles_for_library_channel_tx,
    delete_greek_free_tv_titles_for_library_channels_not_in, enabled_channel_count,
    ensure_greek_free_tv_library, is_known_channel_id, list_greek_free_tv_enabled_channels,
    list_greek_free_tv_libraries, list_greek_free_tv_titles, normalize_channel_id,
    replace_greek_free_tv_enabled_channels, upsert_greek_free_tv_title,
    upsert_greek_free_tv_title_tx, GreekFreeTvTitleRecord, KNOWN_CHANNEL_IDS,
};
pub use libraries::{
    delete_library, get_library, insert_library, insert_library_with_enabled_channels,
    list_libraries, set_library_hidden, set_library_name, update_greek_free_tv_library,
    LibraryRecord,
};
pub use library_scans::{
    get_library_scan, list_library_scans, upsert_library_scan, LibraryScanRecord,
};
pub use media_files::{
    ensure_media_file_migrations, episode_media_file_exists_visible, get_media_file_row,
    list_episode_media_file_versions, list_movie_media_file_versions, media_file_exists_visible,
    pick_default_file_for_title, rewrite_legacy_media_file_ids, MediaFileVersionRecord,
};
pub use media_info::{
    get_media_info, replace_streams_for_file, AudioStreamRecord, MediaInfo, SubtitleStreamRecord,
    VideoStreamRecord,
};
pub use memories::{
    get_memory_item, list_memory_items, list_memory_items_page, scan_memories_library_for_record,
    upsert_memory_item, MemoryItemRecord,
};
pub use music::{
    get_album, get_artist_by_name, get_track_by_title, list_albums, list_artists, list_tracks,
    scan_music_library, upsert_parsed_track, AlbumRecord, ArtistRecord, TrackRecord,
};
pub use progress::{
    effective_duration_ms, get_playback_progress, get_progress, get_progress_for_media,
    is_in_progress, is_official_page_media, is_watched, list_continue_watching, put_progress,
    record_opened, resume_episode_id_for_show, set_progress_watched, ContinueWatchingKind,
    ContinueWatchingRecord, PlaybackProgress, ProgressMode,
};
pub use watch_providers::{
    get_watch_provider_cache, upsert_watch_provider_cache, StoredWatchProvider, WatchCatalogKind,
    WatchProviderCacheRecord,
};
