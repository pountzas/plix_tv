use axum::extract::State;
use axum::http::StatusCode;
use axum::Json;
use media_core::MemoryMediaKind;
use media_db::{list_memory_items, MemoryItemRecord};
use serde::Serialize;

use crate::AppState;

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

pub async fn list_memories_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<MemoryItemDto>>, StatusCode> {
    let rows = list_memory_items(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows.into_iter().map(to_dto).collect()))
}
