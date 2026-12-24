use axum::extract::{Extension, Path, Query, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::LibraryKind;
use media_db::{
    delete_library, get_library, insert_library_with_enabled_channels,
    list_greek_free_tv_enabled_channels, list_libraries, list_library_scans, normalize_channel_id,
    set_library_hidden, update_greek_free_tv_library, DbError, LibraryRecord, LibraryScanRecord,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::{require_trusted_local, TrustedLocal};
use crate::greek_free_tv::{greek_catalog_visible, RegionQuery};
use crate::AppState;

fn library_db_status(err: DbError) -> StatusCode {
    match err {
        DbError::InvalidGreekFreeTvChannel(_) | DbError::InvalidData(_) => StatusCode::BAD_REQUEST,
        _ => StatusCode::INTERNAL_SERVER_ERROR,
    }
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LibraryDto {
    pub id: String,
    pub name: String,
    pub kind: LibraryKindDto,
    pub path: String,
    pub hidden: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub enabled_channels: Option<Vec<String>>,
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
    #[serde(rename = "greekFreeTv")]
    GreekFreeTv,
}

impl From<LibraryKind> for LibraryKindDto {
    fn from(kind: LibraryKind) -> Self {
        match kind {
            LibraryKind::Movies => LibraryKindDto::Movies,
            LibraryKind::Tv => LibraryKindDto::Tv,
            LibraryKind::Music => LibraryKindDto::Music,
            LibraryKind::Memories => LibraryKindDto::Memories,
            LibraryKind::GreekFreeTv => LibraryKindDto::GreekFreeTv,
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
            LibraryKindDto::GreekFreeTv => LibraryKind::GreekFreeTv,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct CreateLibraryRequest {
    pub name: String,
    pub kind: LibraryKindDto,
    #[serde(default)]
    pub path: Option<String>,
    #[serde(default, rename = "enabledChannels")]
    pub enabled_channels: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
pub struct PatchLibraryRequest {
    pub hidden: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PutLibraryRequest {
    pub name: Option<String>,
    pub enabled_channels: Option<Vec<String>>,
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

async fn enabled_channels_for(
    pool: &sqlx::SqlitePool,
    rec: &LibraryRecord,
) -> Result<Option<Vec<String>>, StatusCode> {
    if rec.kind != LibraryKind::GreekFreeTv {
        return Ok(None);
    }
    let channels = list_greek_free_tv_enabled_channels(pool, &rec.id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Some(channels))
}

fn to_dto(
    rec: LibraryRecord,
    last_scan: Option<LastScanDto>,
    enabled_channels: Option<Vec<String>>,
) -> LibraryDto {
    LibraryDto {
        id: rec.id,
        name: rec.name,
        kind: rec.kind.into(),
        path: rec.path,
        hidden: rec.hidden,
        enabled_channels,
        last_scan,
    }
}

fn validate_create(
    body: &CreateLibraryRequest,
) -> Result<(String, Option<Vec<String>>), StatusCode> {
    let kind: LibraryKind = body.kind.into();
    if kind == LibraryKind::GreekFreeTv {
        let channels = body
            .enabled_channels
            .as_deref()
            .ok_or(StatusCode::BAD_REQUEST)?;
        if channels.is_empty() {
            return Err(StatusCode::BAD_REQUEST);
        }
        let mut normalized = Vec::with_capacity(channels.len());
        for channel in channels {
            let Some(id) = normalize_channel_id(channel) else {
                return Err(StatusCode::BAD_REQUEST);
            };
            if !normalized.contains(&id) {
                normalized.push(id);
            }
        }
        return Ok((String::new(), Some(normalized)));
    }
    let path = body
        .path
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or(StatusCode::BAD_REQUEST)?;
    Ok((path.to_string(), None))
}

pub async fn create_library(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    Json(body): Json<CreateLibraryRequest>,
) -> Result<Json<LibraryDto>, StatusCode> {
    require_trusted_local(trusted)?;
    let (path, enabled_channels) = validate_create(&body)?;
    let rec = LibraryRecord {
        id: Uuid::new_v4().to_string(),
        name: body.name,
        kind: body.kind.into(),
        path,
        hidden: false,
    };
    insert_library_with_enabled_channels(&state.pool, &rec, enabled_channels.clone())
        .await
        .map_err(library_db_status)?;
    Ok(Json(to_dto(rec, None, enabled_channels)))
}

pub async fn put_library_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    Path(library_id): Path<String>,
    Json(body): Json<PutLibraryRequest>,
) -> Result<Json<LibraryDto>, StatusCode> {
    require_trusted_local(trusted)?;
    let rec = get_library(&state.pool, &library_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;
    if rec.kind != LibraryKind::GreekFreeTv {
        return Err(StatusCode::BAD_REQUEST);
    }
    let channels = body
        .enabled_channels
        .as_deref()
        .ok_or(StatusCode::BAD_REQUEST)?;
    update_greek_free_tv_library(&state.pool, &library_id, body.name.as_deref(), channels)
        .await
        .map_err(library_db_status)?;
    let rec = get_library(&state.pool, &library_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;
    let last = list_library_scans(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .get(&rec.id)
        .map(scan_record_to_last);
    let enabled = enabled_channels_for(&state.pool, &rec).await?;
    Ok(Json(to_dto(rec, last, enabled)))
}

pub async fn delete_library_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    Path(library_id): Path<String>,
) -> Result<StatusCode, StatusCode> {
    require_trusted_local(trusted)?;
    let rec = get_library(&state.pool, &library_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;
    if rec.kind != LibraryKind::GreekFreeTv {
        return Err(StatusCode::BAD_REQUEST);
    }
    let deleted = delete_library(&state.pool, &library_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if deleted {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(StatusCode::NOT_FOUND)
    }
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
    let enabled = enabled_channels_for(&state.pool, &rec).await?;
    Ok(Json(to_dto(rec, last, enabled)))
}

pub async fn list_libraries_handler(
    State(state): State<AppState>,
    Query(query): Query<RegionQuery>,
) -> Result<Json<Vec<LibraryDto>>, StatusCode> {
    let region_visible = greek_catalog_visible(query.region.as_deref());
    let rows = list_libraries(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let scans = list_library_scans(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let mut out = Vec::with_capacity(rows.len());
    for rec in rows {
        if rec.kind == LibraryKind::GreekFreeTv && !region_visible {
            continue;
        }
        let last = scans.get(&rec.id).map(scan_record_to_last);
        let enabled = enabled_channels_for(&state.pool, &rec).await?;
        out.push(to_dto(rec, last, enabled));
    }
    Ok(Json(out))
}
