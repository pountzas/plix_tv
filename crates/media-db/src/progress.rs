use sqlx::SqlitePool;

use crate::error::DbError;

pub async fn put_progress(
    pool: &SqlitePool,
    media_id: &str,
    position_ms: u64,
) -> Result<(), DbError> {
    let position_ms = i64::try_from(position_ms).unwrap_or(i64::MAX);
    sqlx::query(
        "INSERT INTO playback_progress (media_id, position_ms) VALUES ($1, $2)
         ON CONFLICT(media_id) DO UPDATE SET position_ms = excluded.position_ms",
    )
    .bind(media_id)
    .bind(position_ms)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn get_progress(pool: &SqlitePool, media_id: &str) -> Result<Option<u64>, DbError> {
    let row: Option<i64> = sqlx::query_scalar(
        "SELECT position_ms FROM playback_progress WHERE media_id = $1",
    )
    .bind(media_id)
    .fetch_optional(pool)
    .await?;

    Ok(row.and_then(|position_ms| u64::try_from(position_ms).ok()))
}
