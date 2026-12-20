//! Media domain library (filename parse, probe, scan, playback).

pub mod capabilities;
pub mod edition;
pub mod events;
pub mod filename;
pub mod filename_music;
pub mod greek_free_tv;
pub mod memories;
pub mod metadata;
pub mod pairing;
pub mod pegi;
pub mod playback;
pub mod probe;
pub mod scan;
pub mod versions;

pub use capabilities::{ClientCapabilities, HwAccel};
pub use edition::parse_edition_from_stem;
pub use events::DeviceEvent;
pub use filename::{
    parse_media_file_name, LibraryKind, ParsedEpisode, ParsedMediaName, ParsedMovie,
};
pub use filename_music::{parse_music_file_name, ParsedTrack};
pub use greek_free_tv::stable_greek_free_tv_title_id;
pub use memories::{
    scan_memories_library, stable_memory_item_id, MemoriesScanError, MemoriesScanSummary,
    MemoryCatalog, MemoryItemUpsert, MemoryMediaKind,
};
pub use metadata::{FakeMetadataProvider, MetadataError, MetadataMatch, MetadataProvider};
pub use pairing::{new_pairing_pin, pin_matches, DeviceKind, PairingError, PairingPin};
pub use pegi::title_allowed_for_viewer;
pub use playback::{
    decide, decide_direct_play, encode_path_segment, primary_video_height, PlaybackMode,
    PlaybackPlan,
};
pub use probe::{
    probe_result_from_ffprobe_json, AudioStream, FakeProbe, Probe, ProbeError, ProbeResult,
    SubtitleStream, VideoStream,
};
pub use scan::{
    scan_library, scan_library_with_progress, stable_episode_id, stable_media_file_id,
    stable_movie_id, stable_season_id, stable_show_id, Catalog, CatalogEpisode, CatalogError,
    CatalogMediaFile, CatalogMovie, CatalogSeason, CatalogShow, ScanError, ScanLibrary,
    ScanSummary,
};
pub use versions::{pick_default_media_file_id, VersionCandidate};
