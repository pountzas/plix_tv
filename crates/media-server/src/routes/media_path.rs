use axum::http::StatusCode;
use media_core::ClientCapabilities;
use media_db::{media_file_exists_visible, pick_default_file_for_title};
use sqlx::{Row, SqlitePool};

/// Resolved playable file for movies/episodes (stable file id + path on disk).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlayableMedia {
    pub file_id: String,
    pub path: String,
}

/// Path on disk for a media id: concrete file id, or the default file for a movie/episode id.
pub async fn resolve_media_path(pool: &SqlitePool, id: &str) -> Result<Option<String>, StatusCode> {
    resolve_media_path_with_caps(pool, id, None).await
}

pub async fn resolve_media_path_with_caps(
    pool: &SqlitePool,
    id: &str,
    caps: Option<&ClientCapabilities>,
) -> Result<Option<String>, StatusCode> {
    if let Some(playable) = resolve_playable_media(pool, id, caps).await? {
        return Ok(Some(playable.path));
    }

    for sql in [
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

pub async fn resolve_playable_media(
    pool: &SqlitePool,
    id: &str,
    caps: Option<&ClientCapabilities>,
) -> Result<Option<PlayableMedia>, StatusCode> {
    if let Some(path) = direct_media_file_path(pool, id).await? {
        return Ok(Some(PlayableMedia {
            file_id: id.to_string(),
            path,
        }));
    }

    if let Some(file_id) = pick_default_file_for_title(pool, id, caps)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    {
        if let Some(path) = direct_media_file_path(pool, &file_id).await? {
            return Ok(Some(PlayableMedia { file_id, path }));
        }
    }

    for sql in [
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
            let path: String = row
                .try_get("path")
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            return Ok(Some(PlayableMedia {
                file_id: id.to_string(),
                path,
            }));
        }
    }
    Ok(None)
}

/// `media_files.id` for playback metadata lookup (default file when given a title id).
pub async fn resolve_media_file_id_for_info(
    pool: &SqlitePool,
    id: &str,
    caps: Option<&ClientCapabilities>,
) -> Result<Option<String>, StatusCode> {
    if media_file_exists_visible(pool, id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    {
        return Ok(Some(id.to_string()));
    }
    pick_default_file_for_title(pool, id, caps)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

async fn direct_media_file_path(
    pool: &SqlitePool,
    file_id: &str,
) -> Result<Option<String>, StatusCode> {
    let row = sqlx::query(
        "SELECT mf.path FROM media_files mf
         INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
         WHERE mf.id = ?",
    )
    .bind(file_id)
    .fetch_optional(pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if let Some(row) = row {
        return row
            .try_get("path")
            .map(Some)
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR);
    }
    Ok(None)
}
