use axum::http::StatusCode;
use sqlx::{Row, SqlitePool};

/// Path of a playable item: video `media_files`, music `tracks`, or `memory_items`.
pub async fn resolve_media_path(pool: &SqlitePool, id: &str) -> Result<Option<String>, StatusCode> {
    for sql in [
        "SELECT mf.path FROM media_files mf
         INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
         WHERE mf.id = ?",
        "SELECT t.path FROM tracks t
         INNER JOIN libraries l ON l.id = t.library_id AND l.hidden = 0
         WHERE t.id = ?",
        "SELECT mi.path FROM memory_items mi
         INNER JOIN libraries l ON l.id = mi.library_id AND l.hidden = 0
         WHERE mi.id = ?",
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
