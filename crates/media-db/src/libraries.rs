use media_core::LibraryKind;
use sqlx::{Sqlite, SqlitePool, Transaction};

use crate::error::DbError;
use crate::greek_free_tv::{
    delete_greek_free_tv_titles_for_library_channels_not_in_tx, normalize_channel_id_list,
    replace_greek_free_tv_enabled_channels_tx,
};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LibraryRecord {
    pub id: String,
    pub name: String,
    pub kind: LibraryKind,
    pub path: String,
    pub hidden: bool,
}

fn kind_to_db(kind: LibraryKind) -> &'static str {
    match kind {
        LibraryKind::Movies => "movies",
        LibraryKind::Tv => "tv",
        LibraryKind::Music => "music",
        LibraryKind::Memories => "memories",
        LibraryKind::GreekFreeTv => "greek_free_tv",
    }
}

fn kind_from_db(value: &str) -> Result<LibraryKind, DbError> {
    match value {
        "movies" => Ok(LibraryKind::Movies),
        "tv" => Ok(LibraryKind::Tv),
        "music" => Ok(LibraryKind::Music),
        "memories" => Ok(LibraryKind::Memories),
        "greek_free_tv" => Ok(LibraryKind::GreekFreeTv),
        other => Err(DbError::InvalidLibraryKind(other.to_string())),
    }
}

fn hidden_from_db(value: i64) -> bool {
    value != 0
}

fn hidden_to_db(hidden: bool) -> i32 {
    i32::from(hidden)
}

type LibraryRow = (String, String, String, String, i64);

fn row_to_record((id, name, kind, path, hidden): LibraryRow) -> Result<LibraryRecord, DbError> {
    Ok(LibraryRecord {
        id,
        name,
        kind: kind_from_db(&kind)?,
        path,
        hidden: hidden_from_db(hidden),
    })
}

pub async fn insert_library(pool: &SqlitePool, rec: &LibraryRecord) -> Result<(), DbError> {
    sqlx::query("INSERT INTO libraries (id, name, kind, path, hidden) VALUES ($1, $2, $3, $4, $5)")
        .bind(&rec.id)
        .bind(&rec.name)
        .bind(kind_to_db(rec.kind))
        .bind(&rec.path)
        .bind(hidden_to_db(rec.hidden))
        .execute(pool)
        .await?;
    Ok(())
}

async fn insert_library_tx(
    tx: &mut Transaction<'_, Sqlite>,
    rec: &LibraryRecord,
) -> Result<(), DbError> {
    sqlx::query("INSERT INTO libraries (id, name, kind, path, hidden) VALUES ($1, $2, $3, $4, $5)")
        .bind(&rec.id)
        .bind(&rec.name)
        .bind(kind_to_db(rec.kind))
        .bind(&rec.path)
        .bind(hidden_to_db(rec.hidden))
        .execute(&mut **tx)
        .await?;
    Ok(())
}

/// Inserts a library and optional Greek free TV channel picks in one transaction.
pub async fn insert_library_with_enabled_channels(
    pool: &SqlitePool,
    rec: &LibraryRecord,
    enabled_channels: Option<Vec<String>>,
) -> Result<(), DbError> {
    let mut tx = pool.begin().await?;
    insert_library_tx(&mut tx, rec).await?;
    if let Some(channels) = enabled_channels {
        let normalized = normalize_channel_id_list(channels.iter().map(String::as_str))?;
        replace_greek_free_tv_enabled_channels_tx(&mut tx, &rec.id, &normalized).await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn get_library(pool: &SqlitePool, id: &str) -> Result<Option<LibraryRecord>, DbError> {
    let row: Option<LibraryRow> =
        sqlx::query_as("SELECT id, name, kind, path, hidden FROM libraries WHERE id = $1")
            .bind(id)
            .fetch_optional(pool)
            .await?;

    row.map(row_to_record).transpose()
}

pub async fn list_libraries(pool: &SqlitePool) -> Result<Vec<LibraryRecord>, DbError> {
    let rows: Vec<LibraryRow> =
        sqlx::query_as("SELECT id, name, kind, path, hidden FROM libraries ORDER BY name")
            .fetch_all(pool)
            .await?;

    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        out.push(row_to_record(row)?);
    }
    Ok(out)
}

pub async fn set_library_hidden(
    pool: &SqlitePool,
    id: &str,
    hidden: bool,
) -> Result<bool, DbError> {
    let result = sqlx::query("UPDATE libraries SET hidden = $1 WHERE id = $2")
        .bind(hidden_to_db(hidden))
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

async fn set_library_name_tx(
    tx: &mut Transaction<'_, Sqlite>,
    id: &str,
    name: &str,
) -> Result<(), DbError> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(DbError::InvalidData(
            "library name cannot be blank".to_string(),
        ));
    }
    sqlx::query("UPDATE libraries SET name = $1 WHERE id = $2")
        .bind(trimmed)
        .bind(id)
        .execute(&mut **tx)
        .await?;
    Ok(())
}

/// Updates a Greek free TV library display name and enabled channel ticks.
pub async fn update_greek_free_tv_library(
    pool: &SqlitePool,
    id: &str,
    name: Option<&str>,
    enabled_channels: &[String],
) -> Result<(), DbError> {
    let normalized = normalize_channel_id_list(enabled_channels.iter().map(String::as_str))?;
    if normalized.is_empty() {
        return Err(DbError::InvalidGreekFreeTvChannel("empty".to_string()));
    }
    let mut tx = pool.begin().await?;
    if let Some(name) = name {
        set_library_name_tx(&mut tx, id, name).await?;
    }
    replace_greek_free_tv_enabled_channels_tx(&mut tx, id, &normalized).await?;
    delete_greek_free_tv_titles_for_library_channels_not_in_tx(&mut tx, id, &normalized).await?;
    tx.commit().await?;
    Ok(())
}

pub async fn delete_library(pool: &SqlitePool, id: &str) -> Result<bool, DbError> {
    let result = sqlx::query("DELETE FROM libraries WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}
