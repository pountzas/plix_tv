use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::MemoryMediaKind;
use media_db::{list_memory_items, list_memory_items_page, MemoryItemRecord};
use serde::{Deserialize, Serialize};

use crate::AppState;

const MAX_MEMORIES_PAGE: u32 = 100;

#[derive(Debug, Deserialize)]
pub struct ListMemoriesQuery {
    limit: Option<u32>,
    offset: Option<u32>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MemoryItemDto {
    pub id: String,
    pub library_id: String,
    pub path: String,
    pub media_kind: MemoryMediaKindDto,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub taken_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration_ms: Option<i64>,
}

#[derive(Debug, Serialize, PartialEq, Eq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum MemoryMediaKindDto {
    Photo,
    Video,
}

impl From<MemoryMediaKind> for MemoryMediaKindDto {
    fn from(kind: MemoryMediaKind) -> Self {
        match kind {
            MemoryMediaKind::Photo => MemoryMediaKindDto::Photo,
            MemoryMediaKind::Video => MemoryMediaKindDto::Video,
        }
    }
}

fn to_dto(rec: MemoryItemRecord) -> MemoryItemDto {
    MemoryItemDto {
        id: rec.id,
        library_id: rec.library_id,
        path: rec.path,
        media_kind: rec.media_kind.into(),
        taken_at: rec.taken_at,
        width: rec.width,
        height: rec.height,
        duration_ms: rec.duration_ms,
    }
}

fn resolve_page_limit(limit: Option<u32>) -> Result<i64, StatusCode> {
    match limit {
        Some(0) => Err(StatusCode::BAD_REQUEST),
        Some(value) => Ok(i64::from(value.min(MAX_MEMORIES_PAGE))),
        None => Ok(-1),
    }
}

pub async fn list_memories_handler(
    State(state): State<AppState>,
    Query(query): Query<ListMemoriesQuery>,
) -> Result<Json<Vec<MemoryItemDto>>, StatusCode> {
    let rows = if query.limit.is_none() && query.offset.is_none() {
        list_memory_items(&state.pool)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    } else {
        let limit = resolve_page_limit(query.limit)?;
        let offset = i64::from(query.offset.unwrap_or(0));
        list_memory_items_page(&state.pool, limit, offset)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    };
    Ok(Json(rows.into_iter().map(to_dto).collect()))
}
