use media_core::LibraryKind;
use sqlx::SqlitePool;

use crate::error::DbError;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LibraryRecord {
    pub id: String,
    pub name: String,
    pub kind: LibraryKind,
    pub path: String,
}

fn kind_to_db(kind: LibraryKind) -> &'static str {
    match kind {
        LibraryKind::Movies => "movies",
        LibraryKind::Tv => "tv",
        LibraryKind::Music => "music",
        LibraryKind::Memories => "memories",
    }
}

fn kind_from_db(value: &str) -> Result<LibraryKind, DbError> {
    match value {
        "movies" => Ok(LibraryKind::Movies),
        "tv" => Ok(LibraryKind::Tv),
        "music" => Ok(LibraryKind::Music),
        "memories" => Ok(LibraryKind::Memories),
        other => Err(DbError::InvalidLibraryKind(other.to_string())),
    }
}

pub async fn insert_library(pool: &SqlitePool, rec: &LibraryRecord) -> Result<(), DbError> {
    sqlx::query("INSERT INTO libraries (id, name, kind, path) VALUES ($1, $2, $3, $4)")
        .bind(&rec.id)
        .bind(&rec.name)
        .bind(kind_to_db(rec.kind))
        .bind(&rec.path)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn get_library(pool: &SqlitePool, id: &str) -> Result<Option<LibraryRecord>, DbError> {
    let row: Option<(String, String, String, String)> =
        sqlx::query_as("SELECT id, name, kind, path FROM libraries WHERE id = $1")
            .bind(id)
            .fetch_optional(pool)
            .await?;

    Ok(match row {
        Some((id, name, kind, path)) => Some(LibraryRecord {
            id,
            name,
            kind: kind_from_db(&kind)?,
            path,
        }),
        None => None,
    })
}

pub async fn list_libraries(pool: &SqlitePool) -> Result<Vec<LibraryRecord>, DbError> {
    let rows: Vec<(String, String, String, String)> =
        sqlx::query_as("SELECT id, name, kind, path FROM libraries ORDER BY name")
            .fetch_all(pool)
            .await?;

    let mut out = Vec::with_capacity(rows.len());
    for (id, name, kind, path) in rows {
        out.push(LibraryRecord {
            id,
            name,
            kind: kind_from_db(&kind)?,
            path,
        });
    }
    Ok(out)
}
