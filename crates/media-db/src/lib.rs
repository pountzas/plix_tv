//! SQLite repositories for libraries and catalog.

pub mod catalog;
pub mod error;
pub mod libraries;
pub mod progress;

pub use catalog::{
    get_episode, get_movie, get_season, get_show, list_movies, upsert_movie, upsert_show_tree,
    EpisodeRecord, MovieRecord, SeasonRecord, ShowRecord,
};
pub use error::DbError;
pub use libraries::{insert_library, list_libraries, LibraryRecord};
pub use progress::{get_progress, put_progress};
