use std::collections::HashSet;

use media_core::LibraryKind;
use sqlx::{Sqlite, SqlitePool, Transaction};

use crate::error::DbError;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GreekFreeTvTitleRecord {
    pub id: String,
    pub library_id: String,
    pub channel_id: String,
    pub title: String,
    pub official_page_url: String,
    pub poster_image_id: Option<String>,
}

pub const KNOWN_CHANNEL_IDS: &[&str] =
    &["mega", "open", "alpha", "star", "skai", "ant1", "ertflix"];

#[must_use]
pub fn is_known_channel_id(channel_id: &str) -> bool {
    KNOWN_CHANNEL_IDS
        .iter()
        .any(|id| id.eq_ignore_ascii_case(channel_id))
}

#[must_use]
pub fn normalize_channel_id(channel_id: &str) -> Option<String> {
    let lower = channel_id.trim().to_ascii_lowercase();
    if KNOWN_CHANNEL_IDS.contains(&lower.as_str()) {
        Some(lower)
    } else {
        None
    }
}

pub(crate) fn normalize_channel_id_list(
    channel_ids: impl IntoIterator<Item = impl AsRef<str>>,
) -> Result<Vec<String>, DbError> {
    let mut seen = HashSet::new();
    let mut normalized = Vec::new();
    for id in channel_ids {
        let Some(id) = normalize_channel_id(id.as_ref()) else {
            return Err(DbError::InvalidGreekFreeTvChannel(id.as_ref().to_string()));
        };
        if seen.insert(id.clone()) {
            normalized.push(id);
        }
    }
    Ok(normalized)
}

pub async fn replace_greek_free_tv_enabled_channels(
    pool: &SqlitePool,
    library_id: &str,
    channel_ids: impl IntoIterator<Item = impl AsRef<str>>,
) -> Result<(), DbError> {
    let normalized = normalize_channel_id_list(channel_ids)?;
    let mut tx = pool.begin().await?;
    replace_greek_free_tv_enabled_channels_tx(&mut tx, library_id, &normalized).await?;
    tx.commit().await?;
    Ok(())
}

pub(crate) async fn replace_greek_free_tv_enabled_channels_tx(
    tx: &mut Transaction<'_, Sqlite>,
    library_id: &str,
    normalized: &[String],
) -> Result<(), DbError> {
    sqlx::query("DELETE FROM greek_free_tv_enabled_channels WHERE library_id = ?")
        .bind(library_id)
        .execute(&mut **tx)
        .await?;
    for channel_id in normalized {
        sqlx::query(
            "INSERT INTO greek_free_tv_enabled_channels (library_id, channel_id) VALUES (?, ?)",
        )
        .bind(library_id)
        .bind(channel_id)
        .execute(&mut **tx)
        .await?;
    }
    Ok(())
}

pub async fn list_greek_free_tv_enabled_channels(
    pool: &SqlitePool,
    library_id: &str,
) -> Result<Vec<String>, DbError> {
    let rows = sqlx::query_scalar::<_, String>(
        "SELECT channel_id FROM greek_free_tv_enabled_channels WHERE library_id = ? ORDER BY channel_id",
    )
    .bind(library_id)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

pub async fn list_greek_free_tv_libraries(pool: &SqlitePool) -> Result<Vec<String>, DbError> {
    let rows = sqlx::query_scalar::<_, String>(
        "SELECT id FROM libraries WHERE kind = 'greek_free_tv' ORDER BY name",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

pub async fn upsert_greek_free_tv_title(
    pool: &SqlitePool,
    record: &GreekFreeTvTitleRecord,
) -> Result<(), DbError> {
    sqlx::query(
        "INSERT INTO greek_free_tv_titles (id, library_id, channel_id, title, official_page_url, poster_image_id)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(library_id, channel_id, official_page_url) DO UPDATE SET
           title = excluded.title,
           poster_image_id = excluded.poster_image_id",
    )
    .bind(&record.id)
    .bind(&record.library_id)
    .bind(&record.channel_id)
    .bind(&record.title)
    .bind(&record.official_page_url)
    .bind(&record.poster_image_id)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn upsert_greek_free_tv_title_tx(
    tx: &mut Transaction<'_, Sqlite>,
    record: &GreekFreeTvTitleRecord,
) -> Result<(), DbError> {
    sqlx::query(
        "INSERT INTO greek_free_tv_titles (id, library_id, channel_id, title, official_page_url, poster_image_id)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(library_id, channel_id, official_page_url) DO UPDATE SET
           title = excluded.title,
           poster_image_id = excluded.poster_image_id",
    )
    .bind(&record.id)
    .bind(&record.library_id)
    .bind(&record.channel_id)
    .bind(&record.title)
    .bind(&record.official_page_url)
    .bind(&record.poster_image_id)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub async fn delete_greek_free_tv_titles_for_library(
    pool: &SqlitePool,
    library_id: &str,
) -> Result<(), DbError> {
    sqlx::query("DELETE FROM greek_free_tv_titles WHERE library_id = ?")
        .bind(library_id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn delete_greek_free_tv_titles_for_library_channel(
    pool: &SqlitePool,
    library_id: &str,
    channel_id: &str,
) -> Result<(), DbError> {
    sqlx::query("DELETE FROM greek_free_tv_titles WHERE library_id = ? AND channel_id = ?")
        .bind(library_id)
        .bind(channel_id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn delete_greek_free_tv_titles_for_library_channel_tx(
    tx: &mut Transaction<'_, Sqlite>,
    library_id: &str,
    channel_id: &str,
) -> Result<(), DbError> {
    sqlx::query("DELETE FROM greek_free_tv_titles WHERE library_id = ? AND channel_id = ?")
        .bind(library_id)
        .bind(channel_id)
        .execute(&mut **tx)
        .await?;
    Ok(())
}

/// Drops catalog rows for `library_id` whose `channel_id` is not listed in `keep_channel_ids`.
pub(crate) async fn delete_greek_free_tv_titles_for_library_channels_not_in_tx(
    tx: &mut Transaction<'_, Sqlite>,
    library_id: &str,
    keep_channel_ids: &[String],
) -> Result<(), DbError> {
    if keep_channel_ids.is_empty() {
        sqlx::query("DELETE FROM greek_free_tv_titles WHERE library_id = ?")
            .bind(library_id)
            .execute(&mut **tx)
            .await?;
        return Ok(());
    }
    let keep: HashSet<&str> = keep_channel_ids.iter().map(String::as_str).collect();
    let stale: Vec<String> = sqlx::query_scalar::<_, String>(
        "SELECT DISTINCT channel_id FROM greek_free_tv_titles WHERE library_id = ?",
    )
    .bind(library_id)
    .fetch_all(&mut **tx)
    .await?
    .into_iter()
    .filter(|id| !keep.contains(id.as_str()))
    .collect();
    for channel_id in stale {
        delete_greek_free_tv_titles_for_library_channel_tx(tx, library_id, &channel_id).await?;
    }
    Ok(())
}

/// Drops catalog rows for `library_id` whose `channel_id` is not listed in `keep_channel_ids`.
pub async fn delete_greek_free_tv_titles_for_library_channels_not_in(
    pool: &SqlitePool,
    library_id: &str,
    keep_channel_ids: &[String],
) -> Result<(), DbError> {
    let mut tx = pool.begin().await?;
    delete_greek_free_tv_titles_for_library_channels_not_in_tx(
        &mut tx,
        library_id,
        keep_channel_ids,
    )
    .await?;
    tx.commit().await?;
    Ok(())
}
pub async fn list_greek_free_tv_titles(
    pool: &SqlitePool,
) -> Result<Vec<GreekFreeTvTitleRecord>, DbError> {
    let rows = sqlx::query_as::<_, GreekFreeTvTitleRow>(
        "SELECT t.id, t.library_id, t.channel_id, t.title, t.official_page_url, t.poster_image_id
         FROM greek_free_tv_titles t
         INNER JOIN libraries l ON l.id = t.library_id
         WHERE l.kind = 'greek_free_tv' AND l.hidden = 0
         ORDER BY t.title",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().map(Into::into).collect())
}

#[derive(sqlx::FromRow)]
struct GreekFreeTvTitleRow {
    id: String,
    library_id: String,
    channel_id: String,
    title: String,
    official_page_url: String,
    poster_image_id: Option<String>,
}

impl From<GreekFreeTvTitleRow> for GreekFreeTvTitleRecord {
    fn from(row: GreekFreeTvTitleRow) -> Self {
        Self {
            id: row.id,
            library_id: row.library_id,
            channel_id: row.channel_id,
            title: row.title,
            official_page_url: row.official_page_url,
            poster_image_id: row.poster_image_id,
        }
    }
}

pub async fn enabled_channel_count(pool: &SqlitePool, library_id: &str) -> Result<u64, DbError> {
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM greek_free_tv_enabled_channels WHERE library_id = ?",
    )
    .bind(library_id)
    .fetch_one(pool)
    .await?;
    Ok(u64::try_from(count).unwrap_or(0))
}

pub fn ensure_greek_free_tv_library(
    library: &crate::libraries::LibraryRecord,
) -> Result<(), DbError> {
    if library.kind == LibraryKind::GreekFreeTv {
        Ok(())
    } else {
        Err(DbError::NotGreekFreeTvLibrary(library.id.clone()))
    }
}
