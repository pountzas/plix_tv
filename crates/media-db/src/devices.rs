use media_core::DeviceKind;
use sqlx::SqlitePool;

use crate::error::DbError;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeviceRecord {
    pub id: String,
    pub name: String,
    pub kind: DeviceKind,
    pub token_hash: String,
}

fn kind_to_db(kind: DeviceKind) -> &'static str {
    match kind {
        DeviceKind::Phone => "phone",
        DeviceKind::Tv => "tv",
        DeviceKind::Desktop => "desktop",
    }
}

fn kind_from_db(value: &str) -> Result<DeviceKind, DbError> {
    match value {
        "phone" => Ok(DeviceKind::Phone),
        "tv" => Ok(DeviceKind::Tv),
        "desktop" => Ok(DeviceKind::Desktop),
        other => Err(DbError::InvalidDeviceKind(other.to_string())),
    }
}

pub async fn insert_device(pool: &SqlitePool, rec: &DeviceRecord) -> Result<(), DbError> {
    sqlx::query(
        "INSERT INTO devices (id, name, kind, token_hash) VALUES ($1, $2, $3, $4)",
    )
    .bind(&rec.id)
    .bind(&rec.name)
    .bind(kind_to_db(rec.kind))
    .bind(&rec.token_hash)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn find_device_by_token_hash(
    pool: &SqlitePool,
    token_hash: &str,
) -> Result<Option<DeviceRecord>, DbError> {
    let row: Option<(String, String, String, String)> = sqlx::query_as(
        "SELECT id, name, kind, token_hash FROM devices WHERE token_hash = $1",
    )
    .bind(token_hash)
    .fetch_optional(pool)
    .await?;

    Ok(match row {
        Some((id, name, kind, token_hash)) => Some(DeviceRecord {
            id,
            name,
            kind: kind_from_db(&kind)?,
            token_hash,
        }),
        None => None,
    })
}

pub async fn list_devices(pool: &SqlitePool) -> Result<Vec<DeviceRecord>, DbError> {
    let rows: Vec<(String, String, String, String)> = sqlx::query_as(
        "SELECT id, name, kind, token_hash FROM devices ORDER BY name",
    )
    .fetch_all(pool)
    .await?;

    let mut out = Vec::with_capacity(rows.len());
    for (id, name, kind, token_hash) in rows {
        out.push(DeviceRecord {
            id,
            name,
            kind: kind_from_db(&kind)?,
            token_hash,
        });
    }
    Ok(out)
}

pub async fn get_device(pool: &SqlitePool, id: &str) -> Result<Option<DeviceRecord>, DbError> {
    let row: Option<(String, String, String, String)> = sqlx::query_as(
        "SELECT id, name, kind, token_hash FROM devices WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    Ok(match row {
        Some((id, name, kind, token_hash)) => Some(DeviceRecord {
            id,
            name,
            kind: kind_from_db(&kind)?,
            token_hash,
        }),
        None => None,
    })
}

pub async fn delete_device(pool: &SqlitePool, id: &str) -> Result<(), DbError> {
    sqlx::query("DELETE FROM devices WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}
