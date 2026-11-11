use axum::extract::{Path, Request, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::{new_pairing_pin, pin_matches, DeviceKind, PairingError};
use media_db::{delete_device, insert_device, list_devices, DeviceRecord};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::AppState;

const PAIRING_TTL_SECS: u64 = 300;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingStartResponse {
    pub pin: String,
    pub expires_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingCompleteRequest {
    pub pin: String,
    pub device_name: String,
    pub device_kind: DeviceKindDto,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingCompleteResponse {
    pub device_id: String,
    pub token: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DeviceKindDto {
    Phone,
    Tv,
    Desktop,
}

impl From<DeviceKindDto> for DeviceKind {
    fn from(kind: DeviceKindDto) -> Self {
        match kind {
            DeviceKindDto::Phone => DeviceKind::Phone,
            DeviceKindDto::Tv => DeviceKind::Tv,
            DeviceKindDto::Desktop => DeviceKind::Desktop,
        }
    }
}

impl From<DeviceKind> for DeviceKindDto {
    fn from(kind: DeviceKind) -> Self {
        match kind {
            DeviceKind::Phone => DeviceKindDto::Phone,
            DeviceKind::Tv => DeviceKindDto::Tv,
            DeviceKind::Desktop => DeviceKindDto::Desktop,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceDto {
    pub id: String,
    pub name: String,
    pub kind: DeviceKindDto,
}

fn now_unix() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn unix_to_rfc3339(unix: u64) -> String {
    let secs = i64::try_from(unix).unwrap_or(i64::MAX);
    let datetime =
        time::OffsetDateTime::from_unix_timestamp(secs).unwrap_or(time::OffsetDateTime::UNIX_EPOCH);
    datetime
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_else(|_| "1970-01-01T00:00:00Z".into())
}

pub fn hash_token(token: &str) -> String {
    let digest = Sha256::digest(token.as_bytes());
    hex::encode(digest)
}

fn generate_token() -> String {
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}

pub async fn start_pairing(
    State(state): State<AppState>,
    req: Request,
) -> Result<Json<PairingStartResponse>, StatusCode> {
    if state.lan_enabled && !crate::auth::request_is_trusted_local(&req) {
        return Err(StatusCode::FORBIDDEN);
    }

    let pin = new_pairing_pin(now_unix(), PAIRING_TTL_SECS);
    let response = PairingStartResponse {
        pin: pin.pin.clone(),
        expires_at: unix_to_rfc3339(pin.expires_at_unix),
    };
    *state
        .pairing_pin
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)? = Some(pin);
    Ok(Json(response))
}

pub async fn complete_pairing(
    State(state): State<AppState>,
    Json(body): Json<PairingCompleteRequest>,
) -> Result<Json<PairingCompleteResponse>, StatusCode> {
    let expected = {
        let guard = state
            .pairing_pin
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        guard.clone()
    };
    let expected = expected.ok_or(StatusCode::UNAUTHORIZED)?;

    match pin_matches(&expected, &body.pin, now_unix()) {
        Ok(()) => {}
        Err(PairingError::WrongPin | PairingError::Expired) => {
            return Err(StatusCode::UNAUTHORIZED);
        }
    }

    let token = generate_token();
    let device_id = Uuid::new_v4().to_string();
    let rec = DeviceRecord {
        id: device_id.clone(),
        name: body.device_name,
        kind: body.device_kind.into(),
        token_hash: hash_token(&token),
    };
    insert_device(&state.pool, &rec)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    *state
        .pairing_pin
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)? = None;

    Ok(Json(PairingCompleteResponse { device_id, token }))
}

pub async fn list_devices_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<DeviceDto>>, StatusCode> {
    let rows = list_devices(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(
        rows.into_iter()
            .map(|r| DeviceDto {
                id: r.id,
                name: r.name,
                kind: r.kind.into(),
            })
            .collect(),
    ))
}

pub async fn delete_device_handler(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<StatusCode, StatusCode> {
    delete_device(&state.pool, &id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(StatusCode::NO_CONTENT)
}
