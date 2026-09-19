//! Media domain library (filename parse, probe, scan).

pub mod filename;
pub mod probe;
pub mod scan;

pub use filename::{
    parse_media_file_name, LibraryKind, ParsedEpisode, ParsedMediaName, ParsedMovie,
};
pub use probe::{
    probe_result_from_ffprobe_json, AudioStream, FakeProbe, Probe, ProbeError, ProbeResult,
    SubtitleStream, VideoStream,
};
pub use scan::{
    scan_library, stable_episode_id, stable_movie_id, stable_season_id, stable_show_id, Catalog,
    CatalogEpisode, CatalogError, CatalogMovie, CatalogSeason, CatalogShow, ScanError, ScanLibrary,
    ScanSummary,
};
