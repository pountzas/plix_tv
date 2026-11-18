use axum::extract::{Extension, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::LibraryKind;
use media_db::{insert_library, list_libraries, LibraryRecord};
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
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum LibraryKindDto {
    Movies,
    Tv,
    Music,
}

impl From<LibraryKind> for LibraryKindDto {
    fn from(kind: LibraryKind) -> Self {
        match kind {
            LibraryKind::Movies => LibraryKindDto::Movies,
            LibraryKind::Tv => LibraryKindDto::Tv,
            LibraryKind::Music => LibraryKindDto::Music,
        }
    }
}

impl From<LibraryKindDto> for LibraryKind {
    fn from(kind: LibraryKindDto) -> Self {
        match kind {
            LibraryKindDto::Movies => LibraryKind::Movies,
            LibraryKindDto::Tv => LibraryKind::Tv,
            LibraryKindDto::Music => LibraryKind::Music,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct CreateLibraryRequest {
    pub name: String,
    pub kind: LibraryKindDto,
    pub path: String,
}

fn to_dto(rec: LibraryRecord) -> LibraryDto {
    LibraryDto {
        id: rec.id,
        name: rec.name,
        kind: rec.kind.into(),
        path: rec.path,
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
    };
    insert_library(&state.pool, &rec)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(to_dto(rec)))
}

pub async fn list_libraries_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<LibraryDto>>, StatusCode> {
    let rows = list_libraries(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows.into_iter().map(to_dto).collect()))
}
