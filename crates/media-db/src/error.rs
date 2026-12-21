use thiserror::Error;

#[derive(Debug, Error)]
pub enum DbError {
    #[error(transparent)]
    Sqlx(#[from] sqlx::Error),

    #[error(transparent)]
    Migrate(#[from] sqlx::migrate::MigrateError),

    #[error("invalid library kind: {0}")]
    InvalidLibraryKind(String),

    #[error("invalid device kind: {0}")]
    InvalidDeviceKind(String),

    #[error("invalid stored data: {0}")]
    InvalidData(String),

    #[error("library not found: {0}")]
    LibraryNotFound(String),

    #[error("not a greek free TV library: {0}")]
    NotGreekFreeTvLibrary(String),

    #[error("invalid greek free TV channel: {0}")]
    InvalidGreekFreeTvChannel(String),

    #[error("not an official-page media id: {0}")]
    NotOfficialPageMedia(String),
}
