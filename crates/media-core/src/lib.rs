//! Media domain library (filename parse, probe, scan).

pub mod filename;

pub use filename::{
    parse_media_file_name, LibraryKind, ParsedEpisode, ParsedMediaName, ParsedMovie,
};
