//! TMDB watch-provider cache. Entries refresh after [`DEFAULT_WATCH_PROVIDER_CACHE_TTL`]
//! (24 hours; TMDB allows up to six months).

use std::time::Duration;

use media_core::encode_path_segment;
use media_db::{
    get_watch_provider_cache, upsert_watch_provider_cache, StoredWatchProvider, WatchCatalogKind,
    WatchProviderCacheRecord,
};
use time::format_description::well_known::Rfc3339;
use time::{OffsetDateTime, PrimitiveDateTime};

use crate::tmdb::{
    watch_provider_logo_cache_id, TmdbWatchProviderOffer, TmdbWatchProvidersPayload,
    WatchMonetization,
};
use crate::AppState;

/// How long cached watch-provider rows are reused before a client request refetches TMDB.
pub const DEFAULT_WATCH_PROVIDER_CACHE_TTL: Duration = Duration::from_secs(24 * 60 * 60);

pub const DEFAULT_WATCH_REGION: &str = "GR";

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchProvidersDto {
    pub region: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tmdb_watch_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub justwatch_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fetched_at: Option<String>,
    pub providers: Vec<WatchProviderDto>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchProviderDto {
    pub provider_id: i32,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub logo_url: Option<String>,
    pub monetization: String,
    pub display_priority: i32,
}

/// Validates the `region` query parameter (default `GR` when omitted).
pub fn parse_watch_region_query(region: Option<&str>) -> Result<String, WatchProvidersError> {
    match region.map(str::trim).filter(|value| !value.is_empty()) {
        None => Ok(DEFAULT_WATCH_REGION.to_string()),
        Some(value) => {
            let chars: Vec<char> = value.chars().collect();
            if chars.len() != 2 || !chars.iter().all(|ch| ch.is_ascii_alphabetic()) {
                return Err(WatchProvidersError::BadRequest);
            }
            Ok(value.to_uppercase())
        }
    }
}

pub async fn movie_watch_providers(
    state: &AppState,
    movie_id: &str,
    region: Option<&str>,
) -> Result<WatchProvidersDto, WatchProvidersError> {
    let movie = media_db::get_movie(&state.pool, movie_id)
        .await
        .map_err(|_| WatchProvidersError::Internal)?;
    let Some(movie) = movie else {
        return Err(WatchProvidersError::NotFound);
    };
    let region = parse_watch_region_query(region)?;
    let Some(tmdb_id) = movie.tmdb_id else {
        return Ok(empty_watch_providers(&region));
    };
    load_or_refresh(state, movie_id, WatchCatalogKind::Movie, tmdb_id, &region).await
}

pub async fn show_watch_providers(
    state: &AppState,
    show_id: &str,
    region: Option<&str>,
) -> Result<WatchProvidersDto, WatchProvidersError> {
    let show = media_db::get_show(&state.pool, show_id)
        .await
        .map_err(|_| WatchProvidersError::Internal)?;
    let Some(show) = show else {
        return Err(WatchProvidersError::NotFound);
    };
    let region = parse_watch_region_query(region)?;
    let Some(tmdb_id) = show.tmdb_id else {
        return Ok(empty_watch_providers(&region));
    };
    load_or_refresh(state, show_id, WatchCatalogKind::Show, tmdb_id, &region).await
}

pub async fn prefetch_movie_watch_providers(state: &AppState, movie_id: &str, tmdb_id: i32) {
    let region = DEFAULT_WATCH_REGION.to_string();
    let _ = load_or_refresh(state, movie_id, WatchCatalogKind::Movie, tmdb_id, &region).await;
}

pub async fn prefetch_show_watch_providers(state: &AppState, show_id: &str, tmdb_id: i32) {
    let region = DEFAULT_WATCH_REGION.to_string();
    let _ = load_or_refresh(state, show_id, WatchCatalogKind::Show, tmdb_id, &region).await;
}

#[derive(Debug)]
pub enum WatchProvidersError {
    NotFound,
    BadRequest,
    Internal,
}

async fn load_or_refresh(
    state: &AppState,
    catalog_id: &str,
    kind: WatchCatalogKind,
    tmdb_id: i32,
    region: &str,
) -> Result<WatchProvidersDto, WatchProvidersError> {
    let region = parse_watch_region_query(Some(region))?;
    let cached = get_watch_provider_cache(&state.pool, catalog_id, kind, &region)
        .await
        .ok()
        .flatten();
    if let Some(ref row) = cached {
        if !is_stale(&row.fetched_at, state.watch_provider_cache_ttl) {
            let mut row = row.clone();
            hydrate_logos(state, &mut row).await;
            return Ok(record_to_dto(state, row));
        }
    }
    match fetch_from_tmdb(state, kind, tmdb_id, &region).await {
        Some(payload) => {
            let record = persist_payload(state, catalog_id, kind, &region, payload)
                .await
                .map_err(|_| WatchProvidersError::Internal)?;
            Ok(record_to_dto(state, record))
        }
        None => {
            if let Some(mut stale) = cached {
                hydrate_logos(state, &mut stale).await;
                return Ok(record_to_dto(state, stale));
            }
            Err(WatchProvidersError::Internal)
        }
    }
}

fn empty_watch_providers(region: &str) -> WatchProvidersDto {
    WatchProvidersDto {
        region: parse_watch_region_query(Some(region)).unwrap_or_else(|_| region.to_uppercase()),
        tmdb_watch_url: None,
        justwatch_url: None,
        fetched_at: None,
        providers: Vec::new(),
    }
}

fn is_stale(fetched_at: &str, ttl: Duration) -> bool {
    let Ok(parsed) = PrimitiveDateTime::parse(fetched_at, &Rfc3339) else {
        return true;
    };
    let parsed = parsed.assume_utc();
    let age = OffsetDateTime::now_utc() - parsed;
    age.whole_seconds() >= ttl.as_secs() as i64
}

async fn fetch_from_tmdb(
    state: &AppState,
    kind: WatchCatalogKind,
    tmdb_id: i32,
    region: &str,
) -> Option<TmdbWatchProvidersPayload> {
    match kind {
        WatchCatalogKind::Movie => {
            state
                .tmdb
                .fetch_movie_watch_providers(tmdb_id, region)
                .await
        }
        WatchCatalogKind::Show => state.tmdb.fetch_tv_watch_providers(tmdb_id, region).await,
    }
}

async fn hydrate_logos(state: &AppState, record: &mut WatchProviderCacheRecord) {
    for provider in &mut record.providers {
        if state.posters.contains(&provider.logo_cache_id) {
            continue;
        }
        if let Some(path) = provider.logo_path.as_deref() {
            if let Some(bytes) = state.tmdb.download_provider_logo(path).await {
                state.posters.insert(&provider.logo_cache_id, bytes);
            }
        }
    }
}

async fn persist_payload(
    state: &AppState,
    catalog_id: &str,
    kind: WatchCatalogKind,
    region: &str,
    payload: TmdbWatchProvidersPayload,
) -> Result<WatchProviderCacheRecord, media_db::DbError> {
    let mut stored_providers = Vec::with_capacity(payload.providers.len());
    for offer in payload.providers {
        let logo_cache_id = watch_provider_logo_cache_id(offer.provider_id);
        if let Some(path) = offer.logo_path.as_deref() {
            if let Some(bytes) = state.tmdb.download_provider_logo(path).await {
                state.posters.insert(&logo_cache_id, bytes);
            }
        }
        stored_providers.push(stored_offer(offer, logo_cache_id));
    }
    let fetched_at = OffsetDateTime::now_utc()
        .format(&Rfc3339)
        .unwrap_or_else(|_| "1970-01-01T00:00:00Z".to_string());
    let record = WatchProviderCacheRecord {
        catalog_id: catalog_id.to_string(),
        catalog_kind: kind,
        region: region.to_string(),
        tmdb_watch_url: payload.tmdb_watch_url,
        justwatch_url: payload.justwatch_url,
        fetched_at,
        providers: stored_providers,
    };
    upsert_watch_provider_cache(&state.pool, &record).await?;
    Ok(record)
}

fn stored_offer(offer: TmdbWatchProviderOffer, logo_cache_id: String) -> StoredWatchProvider {
    StoredWatchProvider {
        provider_id: offer.provider_id,
        name: offer.name,
        logo_cache_id,
        logo_path: offer.logo_path,
        monetization: monetization_label(offer.monetization).to_string(),
        display_priority: offer.display_priority,
    }
}

fn monetization_label(value: WatchMonetization) -> &'static str {
    match value {
        WatchMonetization::Flatrate => "flatrate",
        WatchMonetization::Ads => "ads",
        WatchMonetization::Free => "free",
    }
}

fn record_to_dto(state: &AppState, record: WatchProviderCacheRecord) -> WatchProvidersDto {
    WatchProvidersDto {
        region: record.region,
        tmdb_watch_url: record.tmdb_watch_url,
        justwatch_url: record.justwatch_url,
        fetched_at: Some(record.fetched_at),
        providers: record
            .providers
            .into_iter()
            .map(|provider| provider_to_dto(state, provider))
            .collect(),
    }
}

fn provider_to_dto(state: &AppState, provider: StoredWatchProvider) -> WatchProviderDto {
    let logo_url = state
        .posters
        .contains(&provider.logo_cache_id)
        .then(|| format!("/images/{}", encode_path_segment(&provider.logo_cache_id)));
    WatchProviderDto {
        provider_id: provider.provider_id,
        name: provider.name,
        logo_url,
        monetization: provider.monetization,
        display_priority: provider.display_priority,
    }
}

#[cfg(test)]
mod tests {
    use super::{is_stale, normalize_watch_region, DEFAULT_WATCH_PROVIDER_CACHE_TTL};
    use std::time::Duration;
    use time::{Duration as TimeDuration, OffsetDateTime};

    #[test]
    fn default_region_is_gr_when_query_omitted() {
        assert_eq!(normalize_watch_region(None), "GR");
        assert_eq!(normalize_watch_region(Some("")), "GR");
        assert_eq!(normalize_watch_region(Some("us")), "US");
    }

    #[test]
    fn parse_watch_region_query_rejects_invalid_values() {
        use super::parse_watch_region_query;
        use super::WatchProvidersError;
        assert!(matches!(
            parse_watch_region_query(Some("ZZZ")),
            Err(WatchProvidersError::BadRequest)
        ));
        assert!(matches!(
            parse_watch_region_query(Some("G")),
            Err(WatchProvidersError::BadRequest)
        ));
        assert_eq!(parse_watch_region_query(Some("de")).unwrap(), "DE");
    }

    #[test]
    fn cache_ttl_marks_rows_older_than_twenty_four_hours_stale() {
        let fetched_at = (OffsetDateTime::now_utc() - TimeDuration::hours(25))
            .format(&time::format_description::well_known::Rfc3339)
            .unwrap();
        assert!(is_stale(&fetched_at, DEFAULT_WATCH_PROVIDER_CACHE_TTL));
        let fresh = OffsetDateTime::now_utc()
            .format(&time::format_description::well_known::Rfc3339)
            .unwrap();
        assert!(!is_stale(&fresh, DEFAULT_WATCH_PROVIDER_CACHE_TTL));
        assert!(!is_stale(
            &fresh,
            Duration::from_secs(DEFAULT_WATCH_PROVIDER_CACHE_TTL.as_secs())
        ));
    }
}
