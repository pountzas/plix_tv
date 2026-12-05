use std::collections::HashMap;

use sqlx::SqlitePool;

use crate::error::DbError;

#[derive(Debug, Clone, PartialEq, Eq, sqlx::FromRow)]
pub struct LibraryScanRecord {
    pub library_id: String,
    pub files_seen: i64,
    pub movies_upserted: i64,
    pub episodes_upserted: i64,
    pub tracks_upserted: i64,
    pub finished_at: String,
}

pub async fn upsert_library_scan(
    pool: &SqlitePool,
    record: &LibraryScanRecord,
) -> Result<(), DbError> {
    sqlx::query(
        "INSERT INTO library_scans (
            library_id,
            files_seen,
            movies_upserted,
            episodes_upserted,
            tracks_upserted,
            finished_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(library_id) DO UPDATE SET
            files_seen = excluded.files_seen,
            movies_upserted = excluded.movies_upserted,
            episodes_upserted = excluded.episodes_upserted,
            tracks_upserted = excluded.tracks_upserted,
            finished_at = excluded.finished_at",
    )
    .bind(&record.library_id)
    .bind(record.files_seen)
    .bind(record.movies_upserted)
    .bind(record.episodes_upserted)
    .bind(record.tracks_upserted)
    .bind(&record.finished_at)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn get_library_scan(
    pool: &SqlitePool,
    library_id: &str,
) -> Result<Option<LibraryScanRecord>, DbError> {
    let row = sqlx::query_as::<_, LibraryScanRecord>(
        "SELECT library_id, files_seen, movies_upserted, episodes_upserted,
                tracks_upserted, finished_at
         FROM library_scans WHERE library_id = ?",
    )
    .bind(library_id)
    .fetch_optional(pool)
    .await?;
    Ok(row)
}

pub async fn list_library_scans(
    pool: &SqlitePool,
) -> Result<HashMap<String, LibraryScanRecord>, DbError> {
    let rows = sqlx::query_as::<_, LibraryScanRecord>(
        "SELECT library_id, files_seen, movies_upserted, episodes_upserted,
                tracks_upserted, finished_at
         FROM library_scans",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|row| (row.library_id.clone(), row))
        .collect())
}
