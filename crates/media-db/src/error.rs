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
}
