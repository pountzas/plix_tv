use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;

use crate::error::DbError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WatchCatalogKind {
    Movie,
    Show,
}

impl WatchCatalogKind {
    fn as_str(self) -> &'static str {
        match self {
            Self::Movie => "movie",
            Self::Show => "show",
        }
    }

    #[must_use]
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "movie" => Some(Self::Movie),
            "show" => Some(Self::Show),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredWatchProvider {
    pub provider_id: i32,
    pub name: String,
    pub logo_cache_id: String,
    #[serde(default)]
    pub logo_path: Option<String>,
    pub monetization: String,
    pub display_priority: i32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WatchProviderCacheRecord {
    pub catalog_id: String,
    pub catalog_kind: WatchCatalogKind,
    pub region: String,
    pub tmdb_watch_url: Option<String>,
    pub justwatch_url: Option<String>,
    pub fetched_at: String,
    pub providers: Vec<StoredWatchProvider>,
}

type CacheRow = (
    String,
    String,
    String,
    Option<String>,
    Option<String>,
    String,
    String,
);

pub async fn get_watch_provider_cache(
    pool: &SqlitePool,
    catalog_id: &str,
    kind: WatchCatalogKind,
    region: &str,
) -> Result<Option<WatchProviderCacheRecord>, DbError> {
    let row: Option<CacheRow> = sqlx::query_as(
        "SELECT catalog_id, catalog_kind, region, tmdb_watch_url, justwatch_url, fetched_at, providers_json
         FROM watch_provider_cache
         WHERE catalog_id = $1 AND catalog_kind = $2 AND region = $3 COLLATE NOCASE",
    )
    .bind(catalog_id)
    .bind(kind.as_str())
    .bind(region)
    .fetch_optional(pool)
    .await?;

    Ok(row.and_then(|row| row_to_record(row).ok()))
}

pub async fn upsert_watch_provider_cache(
    pool: &SqlitePool,
    record: &WatchProviderCacheRecord,
) -> Result<(), DbError> {
    let providers_json = serde_json::to_string(&record.providers)
        .map_err(|err| DbError::InvalidData(format!("watch provider json encode: {err}")))?;
    sqlx::query(
        "INSERT INTO watch_provider_cache (
           catalog_id, catalog_kind, region, tmdb_watch_url, justwatch_url, fetched_at, providers_json
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT(catalog_id, catalog_kind, region) DO UPDATE SET
           tmdb_watch_url = excluded.tmdb_watch_url,
           justwatch_url = excluded.justwatch_url,
           fetched_at = excluded.fetched_at,
           providers_json = excluded.providers_json",
    )
    .bind(&record.catalog_id)
    .bind(record.catalog_kind.as_str())
    .bind(&record.region)
    .bind(&record.tmdb_watch_url)
    .bind(&record.justwatch_url)
    .bind(&record.fetched_at)
    .bind(providers_json)
    .execute(pool)
    .await?;
    Ok(())
}

fn row_to_record(
    (catalog_id, catalog_kind, region, tmdb_watch_url, justwatch_url, fetched_at, providers_json): CacheRow,
) -> Result<WatchProviderCacheRecord, DbError> {
    let kind = WatchCatalogKind::parse(&catalog_kind).ok_or_else(|| {
        DbError::InvalidData(format!("unknown watch catalog kind {catalog_kind}"))
    })?;
    let providers: Vec<StoredWatchProvider> = serde_json::from_str(&providers_json)
        .map_err(|err| DbError::InvalidData(format!("watch provider json decode: {err}")))?;
    Ok(WatchProviderCacheRecord {
        catalog_id,
        catalog_kind: kind,
        region,
        tmdb_watch_url,
        justwatch_url,
        fetched_at,
        providers,
    })
}
