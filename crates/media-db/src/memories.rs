use media_core::{
    scan_memories_library, MemoriesScanError, MemoriesScanSummary, MemoryCatalog, MemoryItemUpsert,
    MemoryMediaKind, Probe, ScanLibrary,
};
use sqlx::SqlitePool;

use crate::error::DbError;
use crate::libraries::LibraryRecord;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MemoryItemRecord {
    pub id: String,
    pub library_id: String,
    pub path: String,
    pub media_kind: MemoryMediaKind,
    pub taken_at: Option<String>,
    pub width: Option<i32>,
    pub height: Option<i32>,
    pub duration_ms: Option<i64>,
}

fn media_kind_to_db(kind: MemoryMediaKind) -> &'static str {
    match kind {
        MemoryMediaKind::Photo => "photo",
        MemoryMediaKind::Video => "video",
    }
}

fn media_kind_from_db(value: &str) -> Result<MemoryMediaKind, DbError> {
    match value {
        "photo" => Ok(MemoryMediaKind::Photo),
        "video" => Ok(MemoryMediaKind::Video),
        other => Err(DbError::InvalidData(format!("memory media kind: {other}"))),
    }
}

pub async fn upsert_memory_item(
    pool: &SqlitePool,
    item: &MemoryItemRecord,
    seen_at: i64,
) -> Result<(), DbError> {
    sqlx::query(
        "INSERT INTO memory_items (
            id, library_id, path, media_kind, taken_at, width, height, duration_ms, seen_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT(library_id, path) DO UPDATE SET
            media_kind = excluded.media_kind,
            taken_at = excluded.taken_at,
            width = excluded.width,
            height = excluded.height,
            duration_ms = excluded.duration_ms,
            seen_at = excluded.seen_at",
    )
    .bind(&item.id)
    .bind(&item.library_id)
    .bind(&item.path)
    .bind(media_kind_to_db(item.media_kind))
    .bind(&item.taken_at)
    .bind(item.width)
    .bind(item.height)
    .bind(item.duration_ms)
    .bind(seen_at)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn delete_memory_items_not_seen_since(
    pool: &SqlitePool,
    library_id: &str,
    seen_at: i64,
) -> Result<(), DbError> {
    sqlx::query(
        "DELETE FROM memory_items WHERE library_id = $1 AND (seen_at IS NULL OR seen_at < $2)",
    )
    .bind(library_id)
    .bind(seen_at)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn list_memory_items(pool: &SqlitePool) -> Result<Vec<MemoryItemRecord>, DbError> {
    let rows = sqlx::query_as::<_, MemoryItemRow>(
        "SELECT mi.id, mi.library_id, mi.path, mi.media_kind, mi.taken_at, mi.width, mi.height, mi.duration_ms
         FROM memory_items mi
         INNER JOIN libraries l ON l.id = mi.library_id AND l.hidden = 0
         ORDER BY mi.taken_at DESC, mi.path DESC, mi.id DESC",
    )
    .fetch_all(pool)
    .await?;

    rows.into_iter().map(TryInto::try_into).collect()
}

pub async fn list_memory_items_page(
    pool: &SqlitePool,
    limit: i64,
    offset: i64,
) -> Result<Vec<MemoryItemRecord>, DbError> {
    let rows = sqlx::query_as::<_, MemoryItemRow>(
        "SELECT mi.id, mi.library_id, mi.path, mi.media_kind, mi.taken_at, mi.width, mi.height, mi.duration_ms
         FROM memory_items mi
         INNER JOIN libraries l ON l.id = mi.library_id AND l.hidden = 0
         ORDER BY mi.taken_at DESC, mi.path DESC, mi.id DESC
         LIMIT $1 OFFSET $2",
    )
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    rows.into_iter().map(TryInto::try_into).collect()
}

pub async fn get_memory_item(
    pool: &SqlitePool,
    id: &str,
) -> Result<Option<MemoryItemRecord>, DbError> {
    let row = sqlx::query_as::<_, MemoryItemRow>(
        "SELECT mi.id, mi.library_id, mi.path, mi.media_kind, mi.taken_at, mi.width, mi.height, mi.duration_ms
         FROM memory_items mi
         INNER JOIN libraries l ON l.id = mi.library_id AND l.hidden = 0
         WHERE mi.id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;
    row.map(TryInto::try_into).transpose()
}

struct PoolMemoryCatalog<'a> {
    pool: &'a SqlitePool,
}

impl MemoryCatalog for PoolMemoryCatalog<'_> {
    async fn upsert_memory_item(
        &self,
        item: &MemoryItemUpsert,
        seen_at: i64,
    ) -> Result<(), media_core::CatalogError> {
        upsert_memory_item(
            self.pool,
            &MemoryItemRecord {
                id: item.id.clone(),
                library_id: item.library_id.clone(),
                path: item.path.clone(),
                media_kind: item.media_kind,
                taken_at: item.taken_at.clone(),
                width: item.width,
                height: item.height,
                duration_ms: item.duration_ms,
            },
            seen_at,
        )
        .await
        .map_err(|e| media_core::CatalogError::Message(e.to_string()))
    }

    async fn delete_memory_items_not_seen_since(
        &self,
        library_id: &str,
        seen_at: i64,
    ) -> Result<(), media_core::CatalogError> {
        delete_memory_items_not_seen_since(self.pool, library_id, seen_at)
            .await
            .map_err(|e| media_core::CatalogError::Message(e.to_string()))
    }
}

pub async fn scan_memories_library_for_record<P: Probe + ?Sized>(
    pool: &SqlitePool,
    library: &LibraryRecord,
    probe: &P,
    on_progress: Option<&(dyn Fn(u32, u32) + Send + Sync)>,
) -> Result<MemoriesScanSummary, DbError> {
    let scan_lib = ScanLibrary {
        id: library.id.clone(),
        kind: library.kind,
        path: library.path.clone(),
    };
    let catalog = PoolMemoryCatalog { pool };
    scan_memories_library(&catalog, &scan_lib, probe, on_progress)
        .await
        .map_err(|e: MemoriesScanError| DbError::InvalidData(e.to_string()))
}

#[derive(sqlx::FromRow)]
struct MemoryItemRow {
    id: String,
    library_id: String,
    path: String,
    media_kind: String,
    taken_at: Option<String>,
    width: Option<i32>,
    height: Option<i32>,
    duration_ms: Option<i64>,
}

impl TryFrom<MemoryItemRow> for MemoryItemRecord {
    type Error = DbError;

    fn try_from(row: MemoryItemRow) -> Result<Self, Self::Error> {
        Ok(MemoryItemRecord {
            id: row.id,
            library_id: row.library_id,
            path: row.path,
            media_kind: media_kind_from_db(&row.media_kind)?,
            taken_at: row.taken_at,
            width: row.width,
            height: row.height,
            duration_ms: row.duration_ms,
        })
    }
}
