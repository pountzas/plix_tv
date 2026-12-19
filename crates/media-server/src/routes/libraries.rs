use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::LibraryKind;
use media_db::{
    get_library, insert_library, list_libraries, list_library_scans, set_library_hidden,
    LibraryRecord, LibraryScanRecord,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::{require_trusted_local, TrustedLocal};
use crate::AppState;

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LibraryDto {
    pub id: String,
    pub name: String,
    pub kind: LibraryKindDto,
    pub path: String,
    pub hidden: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_scan: Option<LastScanDto>,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LastScanDto {
    pub files_seen: u32,
    pub movies_upserted: u32,
    pub episodes_upserted: u32,
    pub tracks_upserted: u32,
    pub finished_at: String,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum LibraryKindDto {
    Movies,
    Tv,
    Music,
    Memories,
}

impl From<LibraryKind> for LibraryKindDto {
    fn from(kind: LibraryKind) -> Self {
        match kind {
            LibraryKind::Movies => LibraryKindDto::Movies,
            LibraryKind::Tv => LibraryKindDto::Tv,
            LibraryKind::Music => LibraryKindDto::Music,
            LibraryKind::Memories => LibraryKindDto::Memories,
        }
    }
}

impl From<LibraryKindDto> for LibraryKind {
    fn from(kind: LibraryKindDto) -> Self {
        match kind {
            LibraryKindDto::Movies => LibraryKind::Movies,
            LibraryKindDto::Tv => LibraryKind::Tv,
            LibraryKindDto::Music => LibraryKind::Music,
            LibraryKindDto::Memories => LibraryKind::Memories,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct CreateLibraryRequest {
    pub name: String,
    pub kind: LibraryKindDto,
    pub path: String,
}

#[derive(Debug, Deserialize)]
pub struct PatchLibraryRequest {
    pub hidden: bool,
}

fn scan_record_to_last(record: &LibraryScanRecord) -> LastScanDto {
    LastScanDto {
        files_seen: u32::try_from(record.files_seen).unwrap_or(0),
        movies_upserted: u32::try_from(record.movies_upserted).unwrap_or(0),
        episodes_upserted: u32::try_from(record.episodes_upserted).unwrap_or(0),
        tracks_upserted: u32::try_from(record.tracks_upserted).unwrap_or(0),
        finished_at: record.finished_at.clone(),
    }
}

fn to_dto(rec: LibraryRecord, last_scan: Option<LastScanDto>) -> LibraryDto {
    LibraryDto {
        id: rec.id,
        name: rec.name,
        kind: rec.kind.into(),
        path: rec.path,
        hidden: rec.hidden,
        last_scan,
    }
}

pub async fn create_library(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    Json(body): Json<CreateLibraryRequest>,
) -> Result<Json<LibraryDto>, StatusCode> {
    require_trusted_local(trusted)?;
    let rec = LibraryRecord {
        id: Uuid::new_v4().to_string(),
        name: body.name,
        kind: body.kind.into(),
        path: body.path,
        hidden: false,
    };
    insert_library(&state.pool, &rec)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(to_dto(rec, None)))
}

pub async fn patch_library_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    Path(library_id): Path<String>,
    Json(body): Json<PatchLibraryRequest>,
) -> Result<Json<LibraryDto>, StatusCode> {
    require_trusted_local(trusted)?;
    let updated = set_library_hidden(&state.pool, &library_id, body.hidden)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if !updated {
        return Err(StatusCode::NOT_FOUND);
    }
    let rec = get_library(&state.pool, &library_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;
    let last = list_library_scans(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .get(&rec.id)
        .map(scan_record_to_last);
    Ok(Json(to_dto(rec, last)))
}

pub async fn list_libraries_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<LibraryDto>>, StatusCode> {
    let rows = list_libraries(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let scans = list_library_scans(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(
        rows.into_iter()
            .map(|rec| {
                let last = scans.get(&rec.id).map(scan_record_to_last);
                to_dto(rec, last)
            })
            .collect(),
    ))
}
