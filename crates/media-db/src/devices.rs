use media_core::DeviceKind;
use sqlx::SqlitePool;

use crate::error::DbError;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeviceRecord {
    pub id: String,
    pub name: String,
    pub kind: DeviceKind,
    pub token_hash: String,
    pub capabilities_json: Option<String>,
    pub last_seen_at: Option<i64>,
    pub is_admin: bool,
    pub max_pegi: Option<i32>,
}

fn kind_to_db(kind: DeviceKind) -> &'static str {
    match kind {
        DeviceKind::Phone => "phone",
        DeviceKind::Tv => "tv",
        DeviceKind::Desktop => "desktop",
    }
}

type DeviceRow = (
    String,
    String,
    String,
    String,
    Option<String>,
    Option<i64>,
    i64,
    Option<i32>,
);

fn record_from_row(row: DeviceRow) -> Result<DeviceRecord, DbError> {
    let (id, name, kind, token_hash, capabilities_json, last_seen_at, is_admin, max_pegi) = row;
    Ok(DeviceRecord {
        id,
        name,
        kind: kind_from_db(&kind)?,
        token_hash,
        capabilities_json,
        last_seen_at,
        is_admin: is_admin != 0,
        max_pegi,
    })
}

fn kind_from_db(value: &str) -> Result<DeviceKind, DbError> {
    match value {
        "phone" => Ok(DeviceKind::Phone),
        "tv" => Ok(DeviceKind::Tv),
        "desktop" => Ok(DeviceKind::Desktop),
        other => Err(DbError::InvalidDeviceKind(other.to_string())),
    }
}

const DEVICE_SELECT_BY_TOKEN_HASH: &str =
    "SELECT id, name, kind, token_hash, capabilities_json, last_seen_at, is_admin, max_pegi FROM devices WHERE token_hash = $1";

const DEVICE_SELECT_ORDERED: &str =
    "SELECT id, name, kind, token_hash, capabilities_json, last_seen_at, is_admin, max_pegi FROM devices ORDER BY name";

const DEVICE_SELECT_BY_ID: &str =
    "SELECT id, name, kind, token_hash, capabilities_json, last_seen_at, is_admin, max_pegi FROM devices WHERE id = $1";

pub async fn insert_device(pool: &SqlitePool, rec: &DeviceRecord) -> Result<(), DbError> {
    sqlx::query(
        "INSERT INTO devices (id, name, kind, token_hash, capabilities_json, is_admin, max_pegi) VALUES ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(&rec.id)
    .bind(&rec.name)
    .bind(kind_to_db(rec.kind))
    .bind(&rec.token_hash)
    .bind(&rec.capabilities_json)
    .bind(i64::from(rec.is_admin))
    .bind(rec.max_pegi)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn set_device_last_seen_at(
    pool: &SqlitePool,
    id: &str,
    last_seen_at_ms: i64,
) -> Result<(), DbError> {
    sqlx::query("UPDATE devices SET last_seen_at = $1 WHERE id = $2")
        .bind(last_seen_at_ms)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn set_device_capabilities(
    pool: &SqlitePool,
    id: &str,
    capabilities_json: &str,
) -> Result<bool, DbError> {
    let result = sqlx::query("UPDATE devices SET capabilities_json = $1 WHERE id = $2")
        .bind(capabilities_json)
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn set_device_admin(
    pool: &SqlitePool,
    id: &str,
    is_admin: bool,
) -> Result<bool, DbError> {
    let mut tx = pool.begin().await?;
    let updated = if is_admin {
        sqlx::query("UPDATE devices SET is_admin = 1, max_pegi = NULL WHERE id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?
    } else {
        sqlx::query("UPDATE devices SET is_admin = 0 WHERE id = $1 AND is_admin != 0")
            .bind(id)
            .execute(&mut *tx)
            .await?
    };
    if updated.rows_affected() == 0 {
        let exists: Option<i64> = sqlx::query_scalar("SELECT 1 FROM devices WHERE id = $1")
            .bind(id)
            .fetch_optional(&mut *tx)
            .await?;
        tx.commit().await?;
        return Ok(exists.is_some());
    }
    tx.commit().await?;
    Ok(true)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SetMaxPegiOutcome {
    Updated,
    TargetIsAdmin,
    NotFound,
}

pub async fn set_device_max_pegi(
    pool: &SqlitePool,
    id: &str,
    max_pegi: Option<i32>,
) -> Result<SetMaxPegiOutcome, DbError> {
    let result = sqlx::query("UPDATE devices SET max_pegi = $1 WHERE id = $2 AND is_admin = 0")
        .bind(max_pegi)
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() > 0 {
        return Ok(SetMaxPegiOutcome::Updated);
    }
    let is_admin: Option<i64> = sqlx::query_scalar("SELECT is_admin FROM devices WHERE id = $1")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    match is_admin {
        Some(flag) if flag != 0 => Ok(SetMaxPegiOutcome::TargetIsAdmin),
        None | Some(_) => Ok(SetMaxPegiOutcome::NotFound),
    }
}

pub async fn find_device_by_token_hash(
    pool: &SqlitePool,
    token_hash: &str,
) -> Result<Option<DeviceRecord>, DbError> {
    let row: Option<DeviceRow> = sqlx::query_as(DEVICE_SELECT_BY_TOKEN_HASH)
        .bind(token_hash)
        .fetch_optional(pool)
        .await?;

    match row {
        Some(row) => Ok(Some(record_from_row(row)?)),
        None => Ok(None),
    }
}

pub async fn list_devices(pool: &SqlitePool) -> Result<Vec<DeviceRecord>, DbError> {
    let rows: Vec<DeviceRow> = sqlx::query_as(DEVICE_SELECT_ORDERED)
        .fetch_all(pool)
        .await?;

    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        out.push(record_from_row(row)?);
    }
    Ok(out)
}

pub async fn get_device(pool: &SqlitePool, id: &str) -> Result<Option<DeviceRecord>, DbError> {
    let row: Option<DeviceRow> = sqlx::query_as(DEVICE_SELECT_BY_ID)
        .bind(id)
        .fetch_optional(pool)
        .await?;

    match row {
        Some(row) => Ok(Some(record_from_row(row)?)),
        None => Ok(None),
    }
}

pub async fn delete_device(pool: &SqlitePool, id: &str) -> Result<(), DbError> {
    sqlx::query("DELETE FROM devices WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}
