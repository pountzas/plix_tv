use axum::http::StatusCode;
use sqlx::{Row, SqlitePool};

/// Path of a playable item: video `media_files`, music `tracks`, or `memory_items`.
pub async fn resolve_media_path(pool: &SqlitePool, id: &str) -> Result<Option<String>, StatusCode> {
    for sql in [
        "SELECT path FROM media_files WHERE id = ?",
        "SELECT path FROM tracks WHERE id = ?",
        "SELECT path FROM memory_items WHERE id = ?",
    ] {
        let row = sqlx::query(sql)
            .bind(id)
            .fetch_optional(pool)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        if let Some(row) = row {
            return row
                .try_get("path")
                .map(Some)
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR);
        }
    }
    Ok(None)
}
