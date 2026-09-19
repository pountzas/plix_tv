//! SQLite repositories for libraries and catalog.

pub mod error;
pub mod libraries;

pub use error::DbError;
pub use libraries::{insert_library, list_libraries, LibraryRecord};
