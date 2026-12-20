use axum::extract::{Extension, Path, Request, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::{new_pairing_pin, pin_matches, DeviceKind, PairingError};
use media_db::{
    delete_device, get_device, insert_device, list_devices, set_device_admin,
    set_device_capabilities, set_device_max_pegi, DeviceRecord,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use uuid::Uuid;

use super::capabilities::ClientCapabilitiesBody;
use crate::auth::{authorize_delete_device, BearerDevice, TrustedLocal};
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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cert_sha256: Option<String>,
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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub capabilities: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_seen_at: Option<i64>,
    pub is_admin: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_pegi: Option<i32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PatchDeviceAdminRequest {
    pub is_admin: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PatchParentalLimitRequest {
    pub max_pegi: Option<i32>,
}

fn now_unix() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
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
    if !crate::auth::request_is_trusted_local(&req) {
        let Some(token) = crate::auth::bearer_token_from_request(&req) else {
            return Err(StatusCode::FORBIDDEN);
        };
        let token_hash = hash_token(&token);
        let device = media_db::find_device_by_token_hash(&state.pool, &token_hash)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        if device.is_none() {
            return Err(StatusCode::UNAUTHORIZED);
        }
    }

    let pin = new_pairing_pin(now_unix(), PAIRING_TTL_SECS);
    let response = PairingStartResponse {
        pin: pin.pin.clone(),
        expires_at: unix_to_rfc3339(pin.expires_at_unix),
    };
    // Lock order: pairing_pin → pairing_guard
    let mut pin_store = state
        .pairing_pin
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    state
        .pairing_guard
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .reset_for_new_pin();
    *pin_store = Some(pin);
    Ok(Json(response))
}

pub async fn complete_pairing(
    State(state): State<AppState>,
    Json(body): Json<PairingCompleteRequest>,
) -> Result<Json<PairingCompleteResponse>, StatusCode> {
    {
        let mut pin_slot = state
            .pairing_pin
            .lock()
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        let expected = pin_slot.as_ref().ok_or(StatusCode::UNAUTHORIZED)?;
        match pin_matches(expected, &body.pin, now_unix()) {
            Ok(()) => {
                *pin_slot = None;
            }
            Err(PairingError::WrongPin | PairingError::Expired) => {
                let lock_out = state
                    .pairing_guard
                    .lock()
                    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
                    .record_failure();
                if lock_out {
                    *pin_slot = None;
                }
                return Err(StatusCode::UNAUTHORIZED);
            }
        }
    }

    let token = generate_token();
    let device_id = Uuid::new_v4().to_string();
    let kind = body.device_kind.into();
    let rec = DeviceRecord {
        id: device_id.clone(),
        name: body.device_name,
        kind,
        token_hash: hash_token(&token),
        capabilities_json: None,
        last_seen_at: None,
        is_admin: matches!(body.device_kind, DeviceKindDto::Desktop),
        max_pegi: None,
    };
    insert_device(&state.pool, &rec)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let cert_sha256 = state
        .lan_cert_sha256
        .as_ref()
        .map(|pin| pin.as_ref().to_string());

    Ok(Json(PairingCompleteResponse {
        device_id,
        token,
        cert_sha256,
    }))
}

pub async fn list_devices_handler(
    State(state): State<AppState>,
) -> Result<Json<Vec<DeviceDto>>, StatusCode> {
    let rows = list_devices(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let mut devices = Vec::with_capacity(rows.len());
    for row in rows {
        devices.push(DeviceDto {
            id: row.id,
            name: row.name,
            kind: row.kind.into(),
            capabilities: capabilities_value(row.capabilities_json)?,
            last_seen_at: row.last_seen_at,
            is_admin: row.is_admin,
            max_pegi: row.max_pegi,
        });
    }
    Ok(Json(devices))
}

pub async fn put_device_capabilities(
    State(state): State<AppState>,
    Path(id): Path<String>,
    bearer: Option<Extension<BearerDevice>>,
    trusted: Option<Extension<TrustedLocal>>,
    Json(body): Json<ClientCapabilitiesBody>,
) -> Result<StatusCode, StatusCode> {
    if state.lan_enabled {
        let allowed = match (&bearer, &trusted) {
            (Some(Extension(device)), _) => device.id == id,
            (None, Some(Extension(TrustedLocal))) => true,
            (None, None) => false,
        };
        if !allowed {
            return Err(StatusCode::FORBIDDEN);
        }
    }

    if !body.is_complete() {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    let stored = body
        .to_json()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let updated = set_device_capabilities(&state.pool, &id, &stored)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if !updated {
        return Err(StatusCode::NOT_FOUND);
    }
    Ok(StatusCode::NO_CONTENT)
}

fn capabilities_value(raw: Option<String>) -> Result<Option<Value>, StatusCode> {
    let Some(raw) = raw.filter(|value| !value.is_empty()) else {
        return Ok(None);
    };
    serde_json::from_str(&raw)
        .map(Some)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

pub async fn patch_device_admin_handler(
    State(state): State<AppState>,
    Path(id): Path<String>,
    trusted: Option<Extension<TrustedLocal>>,
    Json(body): Json<PatchDeviceAdminRequest>,
) -> Result<StatusCode, StatusCode> {
    crate::auth::require_trusted_local(trusted)?;
    let updated = set_device_admin(&state.pool, &id, body.is_admin)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if !updated {
        return Err(StatusCode::NOT_FOUND);
    }
    Ok(StatusCode::NO_CONTENT)
}

pub async fn patch_parental_limit_handler(
    State(state): State<AppState>,
    Path(id): Path<String>,
    bearer: Option<Extension<BearerDevice>>,
    trusted: Option<Extension<TrustedLocal>>,
    Json(body): Json<PatchParentalLimitRequest>,
) -> Result<StatusCode, StatusCode> {
    let allowed = match (&trusted, &bearer) {
        (Some(Extension(TrustedLocal)), _) => true,
        (None, Some(Extension(device))) => {
            let actor = get_device(&state.pool, &device.id)
                .await
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
                .ok_or(StatusCode::UNAUTHORIZED)?;
            actor.is_admin
        }
        _ => false,
    };
    if !allowed {
        return Err(StatusCode::FORBIDDEN);
    }

    let target = get_device(&state.pool, &id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;
    if target.is_admin {
        return Err(StatusCode::FORBIDDEN);
    }

    if let Some(max) = body.max_pegi {
        if !matches!(max, 3 | 7 | 12 | 16 | 18) {
            return Err(StatusCode::BAD_REQUEST);
        }
    }

    let outcome = set_device_max_pegi(&state.pool, &id, body.max_pegi)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    match outcome {
        media_db::SetMaxPegiOutcome::Updated => Ok(StatusCode::NO_CONTENT),
        media_db::SetMaxPegiOutcome::TargetIsAdmin => Err(StatusCode::FORBIDDEN),
        media_db::SetMaxPegiOutcome::NotFound => Err(StatusCode::NOT_FOUND),
    }
}

pub async fn delete_device_handler(
    State(state): State<AppState>,
    Path(id): Path<String>,
    bearer: Option<Extension<BearerDevice>>,
    trusted: Option<Extension<TrustedLocal>>,
) -> Result<StatusCode, StatusCode> {
    authorize_delete_device(bearer.as_ref(), trusted.as_ref(), &id)?;
    delete_device(&state.pool, &id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    state.media_tickets.revoke_device(&id);
    Ok(StatusCode::NO_CONTENT)
}
