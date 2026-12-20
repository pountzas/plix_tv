use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

use crate::artwork::{ArtworkLookup, ArtworkSource};

/// Environment variable for the TMDB v4 API Read Access Token.
///
/// The value must be the long `eyJ…` JWT from TMDB's API settings. The short
/// v3 API key is rejected with HTTP 401, and posters stay empty.
pub const TMDB_API_KEY_ENV: &str = "TMDB_API_KEY";
const API_BASE: &str = "https://api.themoviedb.org/3";
const IMAGE_BASE: &str = "https://image.tmdb.org/t/p/w500";

const MAX_POSTER_BYTES: usize = 8 * 1024 * 1024;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

/// TMDB movie search. The API key is copied from the environment or passed in.
/// It is sent as an `Authorization` header and is omitted from [`Debug`].
#[derive(Clone)]
pub struct TmdbClient {
    http: reqwest::Client,
    api_base: String,
    image_base: String,
    api_key: Option<String>,
}

impl TmdbClient {
    #[must_use]
    pub fn from_env() -> Self {
        Self::from_key(api_key_from_env())
    }

    #[must_use]
    pub fn from_key(api_key: Option<String>) -> Self {
        Self::with_bases(API_BASE, IMAGE_BASE, api_key)
    }

    pub fn with_bases(
        api_base: impl Into<String>,
        image_base: impl Into<String>,
        api_key: Option<String>,
    ) -> Self {
        Self {
            http: http_client(),
            api_base: trim_base(api_base.into()),
            image_base: trim_base(image_base.into()),
            api_key: api_key.and_then(normalize_key),
        }
    }

    #[must_use]
    pub fn with_timeout(mut self, timeout: Duration) -> Self {
        self.http = http_client_with(timeout);
        self
    }

    #[cfg(test)]
    fn rebase(mut self, api_base: impl Into<String>, image_base: impl Into<String>) -> Self {
        self.api_base = trim_base(api_base.into());
        self.image_base = trim_base(image_base.into());
        self
    }

    pub async fn fetch_movie_lookup(
        &self,
        title: &str,
        year: Option<u16>,
        want_poster: bool,
    ) -> ArtworkLookup {
        let Some(key) = self.api_key.as_ref() else {
            return ArtworkLookup::empty();
        };
        let Ok(mut url) = reqwest::Url::parse(&format!("{}/search/movie", self.api_base)) else {
            return ArtworkLookup::empty();
        };
        {
            let mut pairs = url.query_pairs_mut();
            pairs.append_pair("query", title);
            if let Some(year) = year {
                pairs.append_pair("year", &year.to_string());
            }
        }
        let Some(body) = self.authorized_get(key, url).await else {
            return ArtworkLookup::empty();
        };
        let parsed: SearchResponse = match serde_json::from_str(&body) {
            Ok(parsed) => parsed,
            Err(_) => return ArtworkLookup::empty(),
        };
        let Some((tmdb_id, poster_path)) = choose_movie_hit(parsed.results, year) else {
            return ArtworkLookup::empty();
        };
        let poster_bytes = if want_poster {
            match poster_path {
                Some(path) => self.download_poster(path).await,
                None => None,
            }
        } else {
            None
        };
        ArtworkLookup {
            poster_bytes,
            tmdb_id: Some(tmdb_id),
        }
    }

    pub async fn fetch_show_lookup(&self, title: &str, want_poster: bool) -> ArtworkLookup {
        let Some(key) = self.api_key.as_ref() else {
            return ArtworkLookup::empty();
        };
        let Ok(mut url) = reqwest::Url::parse(&format!("{}/search/tv", self.api_base)) else {
            return ArtworkLookup::empty();
        };
        {
            let mut pairs = url.query_pairs_mut();
            pairs.append_pair("query", title);
        }
        let Some(body) = self.authorized_get(key, url).await else {
            return ArtworkLookup::empty();
        };
        let parsed: TvSearchResponse = match serde_json::from_str(&body) {
            Ok(parsed) => parsed,
            Err(_) => return ArtworkLookup::empty(),
        };
        let Some((tmdb_id, poster_path)) = choose_tv_hit(parsed.results) else {
            return ArtworkLookup::empty();
        };
        let poster_bytes = if want_poster {
            match poster_path {
                Some(path) => self.download_poster(path).await,
                None => None,
            }
        } else {
            None
        };
        ArtworkLookup {
            poster_bytes,
            tmdb_id: Some(tmdb_id),
        }
    }

    pub async fn fetch_poster(&self, title: &str, year: Option<u16>) -> Option<Vec<u8>> {
        ArtworkSource::lookup_movie(self, title, year, true)
            .await
            .poster_bytes
    }

    pub async fn fetch_show_poster(&self, title: &str) -> Option<Vec<u8>> {
        ArtworkSource::lookup_show(self, title, true)
            .await
            .poster_bytes
    }

    pub async fn fetch_tv_season_numbers(&self, tmdb_id: i32) -> Option<Vec<i32>> {
        let key = self.api_key.as_ref()?;
        let url = reqwest::Url::parse(&format!("{}/tv/{}", self.api_base, tmdb_id)).ok()?;
        let body = self.authorized_get(key, url).await?;
        let parsed: TvDetailResponse = serde_json::from_str(&body).ok()?;
        let mut seasons: Vec<i32> = parsed
            .seasons
            .into_iter()
            .filter(|season| season.episode_count.unwrap_or(0) > 0)
            .map(|season| season.season_number)
            .collect();
        seasons.sort_unstable();
        seasons.dedup();
        Some(seasons)
    }

    pub async fn fetch_movie_watch_providers(
        &self,
        tmdb_id: i32,
        region: &str,
    ) -> Option<TmdbWatchProvidersPayload> {
        let key = self.api_key.as_ref()?;
        let url = reqwest::Url::parse(&format!(
            "{}/movie/{tmdb_id}/watch/providers",
            self.api_base
        ))
        .ok()?;
        self.fetch_watch_providers_payload(key, url, region).await
    }

    pub async fn fetch_tv_watch_providers(
        &self,
        tmdb_id: i32,
        region: &str,
    ) -> Option<TmdbWatchProvidersPayload> {
        let key = self.api_key.as_ref()?;
        let url =
            reqwest::Url::parse(&format!("{}/tv/{tmdb_id}/watch/providers", self.api_base)).ok()?;
        self.fetch_watch_providers_payload(key, url, region).await
    }

    pub async fn fetch_movie_watch_providers_catalog(
        &self,
        region: &str,
    ) -> Option<Vec<TmdbRegionProvider>> {
        let key = self.api_key.as_ref()?;
        let mut url =
            reqwest::Url::parse(&format!("{}/watch/providers/movie", self.api_base)).ok()?;
        {
            let mut pairs = url.query_pairs_mut();
            pairs.append_pair("watch_region", region);
        }
        let body = self.authorized_get(key, url).await?;
        let parsed: RegionProvidersResponse = serde_json::from_str(&body).ok()?;
        Some(parsed.results)
    }

    pub async fn fetch_tv_watch_providers_catalog(
        &self,
        region: &str,
    ) -> Option<Vec<TmdbRegionProvider>> {
        let key = self.api_key.as_ref()?;
        let mut url = reqwest::Url::parse(&format!("{}/watch/providers/tv", self.api_base)).ok()?;
        {
            let mut pairs = url.query_pairs_mut();
            pairs.append_pair("watch_region", region);
        }
        let body = self.authorized_get(key, url).await?;
        let parsed: RegionProvidersResponse = serde_json::from_str(&body).ok()?;
        Some(parsed.results)
    }

    async fn fetch_watch_providers_payload(
        &self,
        key: &str,
        url: reqwest::Url,
        region: &str,
    ) -> Option<TmdbWatchProvidersPayload> {
        let body = self.authorized_get(key, url).await?;
        parse_watch_providers_body(&body, region)
    }

    pub(crate) async fn download_provider_logo(&self, logo_path: &str) -> Option<Vec<u8>> {
        if !poster_path_ok(logo_path) {
            return None;
        }
        self.download_poster(logo_path.to_string()).await
    }

    pub async fn fetch_movie_pegi_age(&self, tmdb_id: i32) -> Option<i32> {
        let key = self.api_key.as_ref()?;
        let url = reqwest::Url::parse(&format!("{}/movie/{tmdb_id}/release_dates", self.api_base))
            .ok()?;
        let body = self.authorized_get(key, url).await?;
        parse_pegi_from_release_dates(&body)
    }

    pub async fn fetch_show_pegi_age(&self, tmdb_id: i32) -> Option<i32> {
        let key = self.api_key.as_ref()?;
        let url =
            reqwest::Url::parse(&format!("{}/tv/{tmdb_id}/content_ratings", self.api_base)).ok()?;
        let body = self.authorized_get(key, url).await?;
        parse_pegi_from_content_ratings(&body)
    }

    pub async fn fetch_tv_season_episodes(
        &self,
        tmdb_id: i32,
        season_number: i32,
    ) -> Option<Vec<TmdbSeasonEpisode>> {
        let key = self.api_key.as_ref()?;
        let url = reqwest::Url::parse(&format!(
            "{}/tv/{tmdb_id}/season/{season_number}",
            self.api_base
        ))
        .ok()?;
        let body = self.authorized_get(key, url).await?;
        let parsed: TvSeasonDetailResponse = serde_json::from_str(&body).ok()?;
        let mut episodes: Vec<TmdbSeasonEpisode> = parsed
            .episodes
            .into_iter()
            .map(|episode| TmdbSeasonEpisode {
                episode_number: episode.episode_number,
                name: episode.name.filter(|name| !name.trim().is_empty()),
            })
            .collect();
        episodes.sort_by_key(|episode| episode.episode_number);
        episodes.dedup_by_key(|episode| episode.episode_number);
        Some(episodes)
    }

    async fn authorized_get(&self, key: &str, url: reqwest::Url) -> Option<String> {
        let response = self
            .http
            .get(url)
            .header(reqwest::header::AUTHORIZATION, format!("Bearer {key}"))
            .send()
            .await
            .ok()?;
        if response.status() == reqwest::StatusCode::UNAUTHORIZED {
            static WARNED: std::sync::Once = std::sync::Once::new();
            WARNED.call_once(|| {
                log::warn!(
                    "TMDB rejected TMDB_API_KEY (401); it must be the v4 API Read Access Token. Posters are disabled."
                );
            });
            return None;
        }
        if !response.status().is_success() {
            return None;
        }
        response.text().await.ok()
    }

    async fn download_poster(&self, poster_path: String) -> Option<Vec<u8>> {
        let image_url = format!("{}{poster_path}", self.image_base);
        let image = self.http.get(image_url).send().await.ok()?;
        if !image.status().is_success() {
            return None;
        }
        let bytes = image.bytes().await.ok()?;
        if bytes.is_empty() || bytes.len() > MAX_POSTER_BYTES {
            return None;
        }
        Some(bytes.to_vec())
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TmdbWatchProvidersPayload {
    pub tmdb_watch_url: Option<String>,
    pub justwatch_url: Option<String>,
    pub providers: Vec<TmdbWatchProviderOffer>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TmdbWatchProviderOffer {
    pub provider_id: i32,
    pub name: String,
    pub logo_path: Option<String>,
    pub monetization: WatchMonetization,
    pub display_priority: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WatchMonetization {
    Flatrate,
    Ads,
    Free,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TmdbRegionProvider {
    pub provider_id: i32,
    pub provider_name: String,
}

#[derive(serde::Deserialize)]
struct WatchProvidersResponse {
    results: std::collections::HashMap<String, WatchRegionBlock>,
}

#[derive(serde::Deserialize)]
struct WatchRegionBlock {
    link: Option<String>,
    flatrate: Option<Vec<WatchProviderHit>>,
    #[serde(default)]
    rent: Option<Vec<WatchProviderHit>>,
    #[serde(default)]
    buy: Option<Vec<WatchProviderHit>>,
    ads: Option<Vec<WatchProviderHit>>,
    free: Option<Vec<WatchProviderHit>>,
}

#[derive(serde::Deserialize)]
struct WatchProviderHit {
    provider_id: i32,
    provider_name: String,
    logo_path: Option<String>,
    display_priority: Option<i32>,
}

#[derive(serde::Deserialize)]
struct RegionProvidersResponse {
    results: Vec<TmdbRegionProvider>,
}

impl<'de> serde::Deserialize<'de> for TmdbRegionProvider {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        #[derive(serde::Deserialize)]
        struct Raw {
            provider_id: i32,
            provider_name: String,
        }
        let raw = Raw::deserialize(deserializer)?;
        Ok(Self {
            provider_id: raw.provider_id,
            provider_name: raw.provider_name,
        })
    }
}

#[derive(serde::Deserialize)]
struct ReleaseDatesResponse {
    results: Vec<ReleaseDatesCountry>,
}

#[derive(serde::Deserialize)]
struct ReleaseDatesCountry {
    iso_3166_1: String,
    release_dates: Vec<ReleaseDateEntry>,
}

#[derive(serde::Deserialize)]
struct ReleaseDateEntry {
    certification: String,
}

#[derive(serde::Deserialize)]
struct ContentRatingsResponse {
    results: Vec<ContentRatingCountry>,
}

#[derive(serde::Deserialize)]
struct ContentRatingCountry {
    iso_3166_1: String,
    rating: String,
}

fn normalize_gr_k_age_to_pegi(age: i32) -> Option<i32> {
    if age < 0 {
        return None;
    }
    Some(match age {
        0..=3 => 3,
        4..=7 => 7,
        8..=12 => 12,
        13..=16 => 16,
        _ => 18,
    })
}

fn parse_gr_pegi_cert(cert: &str) -> Option<i32> {
    let upper = cert.trim().to_uppercase();
    if upper == "K" {
        return Some(3);
    }
    if let Some(suffix) = upper.strip_prefix('K') {
        let suffix = suffix.trim();
        if suffix.is_empty() {
            return Some(3);
        }
        let digits = if let Some(rest) = suffix.strip_prefix('-') {
            if rest.is_empty() || rest.starts_with('-') {
                return None;
            }
            rest
        } else if suffix.chars().all(|c| c.is_ascii_digit()) {
            suffix
        } else {
            return None;
        };
        if !digits.chars().all(|c| c.is_ascii_digit()) {
            return None;
        }
        let age = digits.parse::<i32>().ok()?;
        return normalize_gr_k_age_to_pegi(age);
    }
    upper
        .parse::<i32>()
        .ok()
        .filter(|&age| matches!(age, 3 | 7 | 12 | 16 | 18))
}

#[allow(clippy::match_same_arms)]
pub(crate) fn map_country_cert_to_pegi(country: &str, cert: &str) -> Option<i32> {
    let country = country.trim().to_uppercase();
    let cert = cert.trim().to_uppercase();
    if country == "GR" {
        return parse_gr_pegi_cert(&cert);
    }
    if country == "US" {
        if let Some(pegi) = match cert.as_str() {
            "TV-Y" | "TV-G" => Some(3),
            "TV-Y7" | "TV-Y7-FV" => Some(7),
            "TV-PG" => Some(12),
            "TV-14" => Some(16),
            "TV-MA" => Some(18),
            _ => None,
        } {
            return Some(pegi);
        }
    }
    match (country.as_str(), cert.as_str()) {
        ("US", "G" | "PG") => Some(3),
        ("US", "PG-13") => Some(12),
        ("US", "R") => Some(16),
        ("US", "NC-17") => Some(18),
        ("GB", "U") => Some(3),
        ("GB", "PG") => Some(12),
        ("GB", "12" | "12A") => Some(12),
        ("GB", "15") => Some(16),
        ("GB", "18") => Some(18),
        ("DE", "0") => Some(3),
        ("DE", "6") => Some(7),
        ("DE", "12") => Some(12),
        ("DE", "16") => Some(16),
        ("DE", "18") => Some(18),
        _ => None,
    }
}

pub(crate) fn parse_pegi_from_release_dates(body: &str) -> Option<i32> {
    let parsed: ReleaseDatesResponse = serde_json::from_str(body).ok()?;
    for block in &parsed.results {
        if !block.iso_3166_1.eq_ignore_ascii_case("GR") {
            continue;
        }
        for entry in &block.release_dates {
            if let Some(pegi) = map_country_cert_to_pegi(&block.iso_3166_1, &entry.certification) {
                return Some(pegi);
            }
        }
    }
    for block in &parsed.results {
        for entry in &block.release_dates {
            if let Some(pegi) = map_country_cert_to_pegi(&block.iso_3166_1, &entry.certification) {
                return Some(pegi);
            }
        }
    }
    None
}

pub(crate) fn parse_pegi_from_content_ratings(body: &str) -> Option<i32> {
    let parsed: ContentRatingsResponse = serde_json::from_str(body).ok()?;
    let mut fallback = None;
    for row in &parsed.results {
        let Some(pegi) = map_country_cert_to_pegi(&row.iso_3166_1, &row.rating) else {
            continue;
        };
        if row.iso_3166_1.eq_ignore_ascii_case("GR") {
            return Some(pegi);
        }
        fallback.get_or_insert(pegi);
    }
    fallback
}

fn parse_watch_providers_body(body: &str, region: &str) -> Option<TmdbWatchProvidersPayload> {
    let parsed: WatchProvidersResponse = serde_json::from_str(body).ok()?;
    let region_key = region.trim().to_uppercase();
    let Some(block) = parsed.results.get(&region_key) else {
        return Some(TmdbWatchProvidersPayload {
            tmdb_watch_url: None,
            justwatch_url: None,
            providers: Vec::new(),
        });
    };
    let _ = (&block.rent, &block.buy);
    let mut providers = Vec::new();
    append_offers(
        &mut providers,
        block.flatrate.as_ref(),
        WatchMonetization::Flatrate,
    );
    append_offers(&mut providers, block.ads.as_ref(), WatchMonetization::Ads);
    append_offers(&mut providers, block.free.as_ref(), WatchMonetization::Free);
    providers.sort_by_key(|offer| offer.display_priority);
    Some(TmdbWatchProvidersPayload {
        tmdb_watch_url: sanitize_tmdb_watch_url(block.link.as_deref()),
        justwatch_url: derive_justwatch_url(block.link.as_deref()),
        providers,
    })
}

fn append_offers(
    out: &mut Vec<TmdbWatchProviderOffer>,
    hits: Option<&Vec<WatchProviderHit>>,
    monetization: WatchMonetization,
) {
    let Some(hits) = hits else {
        return;
    };
    for hit in hits {
        out.push(TmdbWatchProviderOffer {
            provider_id: hit.provider_id,
            name: hit.provider_name.clone(),
            logo_path: hit.logo_path.clone(),
            monetization,
            display_priority: hit.display_priority.unwrap_or(i32::MAX),
        });
    }
}

fn host_matches_suffix(host: &str, domain: &str) -> bool {
    host == domain || host.ends_with(&format!(".{domain}"))
}

fn https_url_with_host(raw: &str, host_ok: impl Fn(&str) -> bool) -> Option<String> {
    let url = reqwest::Url::parse(raw.trim()).ok()?;
    let host = url.host_str()?;
    (url.scheme() == "https" && host_ok(host)).then(|| url.to_string())
}

fn derive_justwatch_url(tmdb_link: Option<&str>) -> Option<String> {
    https_url_with_host(tmdb_link?, |host| {
        host_matches_suffix(host, "justwatch.com")
    })
}

fn sanitize_tmdb_watch_url(link: Option<&str>) -> Option<String> {
    https_url_with_host(link?, |host| host_matches_suffix(host, "themoviedb.org"))
}

pub fn watch_provider_logo_cache_id(provider_id: i32) -> String {
    format!("watch-provider:{provider_id}")
}

#[derive(serde::Deserialize)]
struct SearchResponse {
    results: Vec<SearchHit>,
}

#[derive(serde::Deserialize)]
struct TvSearchResponse {
    results: Vec<TvSearchHit>,
}

#[derive(serde::Deserialize)]
struct SearchHit {
    id: i32,
    release_date: Option<String>,
    poster_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TmdbSeasonEpisode {
    pub episode_number: i32,
    pub name: Option<String>,
}

#[derive(serde::Deserialize)]
struct TvDetailResponse {
    seasons: Vec<TvDetailSeason>,
}

#[derive(serde::Deserialize)]
struct TvDetailSeason {
    season_number: i32,
    episode_count: Option<i32>,
}

#[derive(serde::Deserialize)]
struct TvSeasonDetailResponse {
    episodes: Vec<TvSeasonEpisodeHit>,
}

#[derive(serde::Deserialize)]
struct TvSeasonEpisodeHit {
    episode_number: i32,
    name: Option<String>,
}

#[derive(serde::Deserialize)]
struct TvSearchHit {
    id: i32,
    #[serde(rename = "first_air_date")]
    _first_air_date: Option<String>,
    poster_path: Option<String>,
}

fn choose_movie_hit(results: Vec<SearchHit>, year: Option<u16>) -> Option<(i32, Option<String>)> {
    let tmdb_id = choose_movie_tmdb_id(&results, year)?;
    let poster_path = choose_poster_path(results, year);
    Some((tmdb_id, poster_path))
}

fn choose_movie_tmdb_id(results: &[SearchHit], year: Option<u16>) -> Option<i32> {
    if results.is_empty() {
        return None;
    }
    if let Some(year) = year {
        let prefix = year.to_string();
        if let Some(hit) = results.iter().find(|hit| {
            hit.release_date
                .as_ref()
                .is_some_and(|value| value.starts_with(&prefix))
        }) {
            return Some(hit.id);
        }
    }
    Some(results[0].id)
}

fn choose_poster_path(results: Vec<SearchHit>, year: Option<u16>) -> Option<String> {
    let with_poster: Vec<(Option<String>, String)> = results
        .into_iter()
        .filter_map(|hit| {
            let path = hit.poster_path?;
            poster_path_ok(&path).then_some((hit.release_date, path))
        })
        .collect();
    if let Some(year) = year {
        let prefix = year.to_string();
        if let Some((_, path)) = with_poster.iter().find(|(date, _)| {
            date.as_ref()
                .is_some_and(|value| value.starts_with(&prefix))
        }) {
            return Some(path.clone());
        }
    }
    with_poster.into_iter().next().map(|(_, path)| path)
}

fn choose_tv_hit(results: Vec<TvSearchHit>) -> Option<(i32, Option<String>)> {
    if results.is_empty() {
        return None;
    }
    let tmdb_id = results[0].id;
    let poster_path = choose_tv_poster_path(results);
    Some((tmdb_id, poster_path))
}

fn choose_tv_poster_path(results: Vec<TvSearchHit>) -> Option<String> {
    results.into_iter().find_map(|hit| {
        let path = hit.poster_path?;
        poster_path_ok(&path).then_some(path)
    })
}

fn poster_path_ok(path: &str) -> bool {
    let Some(rest) = path.strip_prefix('/') else {
        return false;
    };
    !rest.is_empty()
        && !rest.contains("..")
        && !rest.contains('\\')
        && !rest.contains('/')
        && !rest.contains(':')
}

fn http_client() -> reqwest::Client {
    http_client_with(REQUEST_TIMEOUT)
}

fn http_client_with(timeout: Duration) -> reqwest::Client {
    reqwest::Client::builder()
        .user_agent("plix-tv")
        .connect_timeout(CONNECT_TIMEOUT)
        .timeout(timeout)
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}

impl ArtworkSource for TmdbClient {
    fn lookup_movie<'a>(
        &'a self,
        title: &'a str,
        year: Option<u16>,
        want_poster: bool,
    ) -> Pin<Box<dyn Future<Output = ArtworkLookup> + Send + 'a>> {
        Box::pin(async move { self.fetch_movie_lookup(title, year, want_poster).await })
    }

    fn lookup_show<'a>(
        &'a self,
        title: &'a str,
        want_poster: bool,
    ) -> Pin<Box<dyn Future<Output = ArtworkLookup> + Send + 'a>> {
        Box::pin(async move { self.fetch_show_lookup(title, want_poster).await })
    }

    fn poster_bytes<'a>(
        &'a self,
        title: &'a str,
        year: Option<u16>,
    ) -> Pin<Box<dyn Future<Output = Option<Vec<u8>>> + Send + 'a>> {
        Box::pin(async move { self.fetch_poster(title, year).await })
    }

    fn show_poster_bytes<'a>(
        &'a self,
        title: &'a str,
    ) -> Pin<Box<dyn Future<Output = Option<Vec<u8>>> + Send + 'a>> {
        Box::pin(async move { self.fetch_show_poster(title).await })
    }
}

impl std::fmt::Debug for TmdbClient {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("TmdbClient")
            .field("api_base", &self.api_base)
            .field("image_base", &self.image_base)
            .field("has_api_key", &self.api_key.is_some())
            .finish_non_exhaustive()
    }
}

pub fn api_key_from_env() -> Option<String> {
    std::env::var(TMDB_API_KEY_ENV).ok().and_then(normalize_key)
}

fn normalize_key(key: impl AsRef<str>) -> Option<String> {
    let trimmed = key.as_ref().trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

fn trim_base(base: impl AsRef<str>) -> String {
    base.as_ref().trim_end_matches('/').to_string()
}

#[cfg(test)]
mod tests {
    #![allow(clippy::expect_used, clippy::panic, clippy::missing_panics_doc)] // TMDB routing unit tests use expect on canned HTTP fixtures.
    use std::sync::{Arc, Mutex};
    use std::time::Duration;

    use axum::body::Body;
    use axum::extract::{Request, State};
    use axum::http::{header, StatusCode};
    use axum::response::{IntoResponse, Response};
    use axum::routing::get;
    use axum::Router;
    use tokio::net::TcpListener;

    use super::{TmdbClient, TMDB_API_KEY_ENV};

    const FAKE_JPEG: &[u8] = b"\xff\xd8fake";

    static ENV_LOCK: Mutex<()> = Mutex::new(());

    #[derive(Clone)]
    struct Hit {
        path: String,
        authorization: Option<String>,
    }

    #[derive(Clone)]
    struct FakeState {
        hits: Arc<Mutex<Vec<Hit>>>,
        fail_search: bool,
        delay: Option<Duration>,
        unauthorized: bool,
    }

    async fn spawn_fake(fail_search: bool) -> (String, Arc<Mutex<Vec<Hit>>>) {
        spawn_fake_with(fail_search, None, false).await
    }

    async fn spawn_fake_tv(fail_search: bool) -> (String, Arc<Mutex<Vec<Hit>>>) {
        let hits = Arc::new(Mutex::new(Vec::new()));
        let state = FakeState {
            hits: hits.clone(),
            fail_search,
            delay: None,
            unauthorized: false,
        };
        let app = Router::new()
            .route("/search/tv", get(tv_search))
            .route("/tv-poster.jpg", get(poster))
            .with_state(state);
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let addr = listener.local_addr().expect("addr");
        tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });
        (format!("http://{addr}"), hits)
    }

    async fn spawn_fake_with(
        fail_search: bool,
        delay: Option<Duration>,
        unauthorized: bool,
    ) -> (String, Arc<Mutex<Vec<Hit>>>) {
        let hits = Arc::new(Mutex::new(Vec::new()));
        let state = FakeState {
            hits: hits.clone(),
            fail_search,
            delay,
            unauthorized,
        };
        let app = Router::new()
            .route("/search/movie", get(search))
            .route("/poster.jpg", get(poster))
            .with_state(state);
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let addr = listener.local_addr().expect("addr");
        tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });
        (format!("http://{addr}"), hits)
    }

    async fn tv_search(State(state): State<FakeState>, request: Request) -> Response {
        if let Some(delay) = state.delay {
            tokio::time::sleep(delay).await;
        }
        let path = request.uri().to_string();
        let authorization = request
            .headers()
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .map(str::to_string);
        state.hits.lock().expect("hits").push(Hit {
            path: path.clone(),
            authorization,
        });
        if state.unauthorized {
            return StatusCode::UNAUTHORIZED.into_response();
        }
        if state.fail_search {
            return StatusCode::INTERNAL_SERVER_ERROR.into_response();
        }
        let body = if path.contains("The+Bear") || path.contains("The%20Bear") {
            r#"{"results":[{"id":136315,"name":"The Bear","first_air_date":"2022-06-23","poster_path":"/tv-poster.jpg"}]}"#
        } else {
            r#"{"results":[]}"#
        };
        (
            StatusCode::OK,
            [(header::CONTENT_TYPE, "application/json")],
            Body::from(body),
        )
            .into_response()
    }

    async fn search(State(state): State<FakeState>, request: Request) -> Response {
        if let Some(delay) = state.delay {
            tokio::time::sleep(delay).await;
        }
        let path = request.uri().to_string();
        let authorization = request
            .headers()
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .map(str::to_string);
        state.hits.lock().expect("hits").push(Hit {
            path: path.clone(),
            authorization,
        });
        if state.unauthorized {
            return StatusCode::UNAUTHORIZED.into_response();
        }
        if state.fail_search {
            return StatusCode::INTERNAL_SERVER_ERROR.into_response();
        }
        let body = if path.contains("query=Heat") {
            r#"{"results":[{"id":949,"title":"Heat","release_date":"1995-12-15","poster_path":"/poster.jpg"}]}"#
        } else {
            r#"{"results":[]}"#
        };
        (
            StatusCode::OK,
            [(header::CONTENT_TYPE, "application/json")],
            Body::from(body),
        )
            .into_response()
    }

    async fn poster(State(state): State<FakeState>, request: Request) -> Response {
        state.hits.lock().expect("hits").push(Hit {
            path: request.uri().to_string(),
            authorization: request
                .headers()
                .get(header::AUTHORIZATION)
                .and_then(|value| value.to_str().ok())
                .map(str::to_string),
        });
        (
            StatusCode::OK,
            [(header::CONTENT_TYPE, "image/jpeg")],
            Body::from(FAKE_JPEG),
        )
            .into_response()
    }

    fn client_from_env(base: &str, key: Option<&str>) -> TmdbClient {
        let _guard = ENV_LOCK.lock().expect("env lock");
        let previous = std::env::var(TMDB_API_KEY_ENV).ok();
        match key {
            Some(key) => std::env::set_var(TMDB_API_KEY_ENV, key),
            None => std::env::remove_var(TMDB_API_KEY_ENV),
        }
        let client = TmdbClient::from_env().rebase(base, base);
        match previous {
            Some(value) => std::env::set_var(TMDB_API_KEY_ENV, value),
            None => std::env::remove_var(TMDB_API_KEY_ENV),
        }
        client
    }

    #[tokio::test]
    async fn tmdb_match_downloads_poster_and_sends_env_key_as_header() {
        let (base, hits) = spawn_fake(false).await;
        let client = client_from_env(&base, Some("header-key"));
        let bytes = client.fetch_poster("Heat", Some(1995)).await;

        assert_eq!(bytes.as_deref(), Some(FAKE_JPEG));
        let hits = hits.lock().expect("hits");
        let search = hits
            .iter()
            .find(|hit| hit.path.starts_with("/search/movie"))
            .expect("search request");
        assert_eq!(search.authorization.as_deref(), Some("Bearer header-key"));
        assert!(search.path.contains("query=Heat"));
        assert!(search.path.contains("year=1995"));
        let poster = hits
            .iter()
            .find(|hit| hit.path == "/poster.jpg")
            .expect("poster download");
        assert!(poster.authorization.is_none());
        let rendered = format!("{client:?}");
        assert!(rendered.contains(&base));
        assert!(!rendered.contains("themoviedb.org"));
        assert!(!rendered.contains("header-key"));
    }

    #[tokio::test]
    async fn missing_or_blank_key_skips_tmdb() {
        let (base, hits) = spawn_fake(false).await;
        let missing = client_from_env(&base, None);
        assert!(missing.fetch_poster("Heat", Some(1995)).await.is_none());
        let blank = TmdbClient::with_bases(&base, &base, Some("   ".into()));
        assert!(blank.fetch_poster("Heat", Some(1995)).await.is_none());
        assert_eq!(hits.lock().expect("hits").len(), 0);
    }

    #[tokio::test]
    async fn failed_lookup_returns_no_poster_after_the_search() {
        let (base, failed) = spawn_fake(true).await;
        let client = TmdbClient::with_bases(&base, &base, Some("header-key".into()));
        assert!(client.fetch_poster("Heat", Some(1995)).await.is_none());
        assert_eq!(failed.lock().expect("hits").len(), 1);

        let (base, empty) = spawn_fake(false).await;
        let client = TmdbClient::with_bases(&base, &base, Some("header-key".into()));
        assert!(client.fetch_poster("Other", None).await.is_none());
        let hits = empty.lock().expect("hits");
        assert_eq!(hits.len(), 1);
        assert!(hits[0].path.starts_with("/search/movie"));
        assert!(hits[0].path.contains("query=Other"));
    }

    #[tokio::test]
    async fn slow_search_returns_no_poster() {
        let (base, _) = spawn_fake_with(false, Some(Duration::from_secs(1)), false).await;
        let client = TmdbClient::with_bases(&base, &base, Some("header-key".into()))
            .with_timeout(Duration::from_millis(200));
        assert!(client.fetch_poster("Heat", Some(1995)).await.is_none());
    }

    #[tokio::test]
    async fn unauthorized_token_returns_no_poster() {
        let (base, hits) = spawn_fake_with(false, None, true).await;
        let client = TmdbClient::with_bases(&base, &base, Some("v3-key-not-logged".into()));
        assert!(client.fetch_poster("Heat", Some(1995)).await.is_none());
        assert_eq!(hits.lock().expect("hits").len(), 1);
    }

    #[tokio::test]
    async fn tmdb_tv_search_downloads_show_poster_and_sends_env_key_as_header() {
        let (base, hits) = spawn_fake_tv(false).await;
        let client = client_from_env(&base, Some("header-key"));
        let bytes = client.fetch_show_poster("The Bear").await;

        assert_eq!(bytes.as_deref(), Some(FAKE_JPEG));
        let hits = hits.lock().expect("hits");
        let search = hits
            .iter()
            .find(|hit| hit.path.starts_with("/search/tv"))
            .expect("tv search request");
        assert_eq!(search.authorization.as_deref(), Some("Bearer header-key"));
        assert!(search.path.contains("query=The+Bear") || search.path.contains("query=The Bear"));
        let poster = hits
            .iter()
            .find(|hit| hit.path == "/tv-poster.jpg")
            .expect("poster download");
        assert!(poster.authorization.is_none());
    }

    #[tokio::test]
    async fn tv_search_without_key_makes_no_request() {
        let (base, hits) = spawn_fake_tv(false).await;
        let client = client_from_env(&base, None);
        assert!(client.fetch_show_poster("The Bear").await.is_none());
        assert_eq!(hits.lock().expect("hits").len(), 0);
    }

    #[tokio::test]
    async fn tv_search_server_error_returns_no_poster() {
        let (base, hits) = spawn_fake_tv(true).await;
        let client = TmdbClient::with_bases(&base, &base, Some("header-key".into()));
        assert!(client.fetch_show_poster("The Bear").await.is_none());
        assert_eq!(hits.lock().expect("hits").len(), 1);
    }

    #[test]
    fn pegi_prefers_gr_release_cert() {
        let body = r#"{"results":[
          {"iso_3166_1":"US","release_dates":[{"certification":"R"}]},
          {"iso_3166_1":"GR","release_dates":[{"certification":"16"}]}
        ]}"#;
        assert_eq!(super::parse_pegi_from_release_dates(body), Some(16));
    }

    #[test]
    fn pegi_maps_us_when_gr_missing() {
        let body = r#"{"results":[
          {"iso_3166_1":"US","release_dates":[{"certification":"PG-13"}]}
        ]}"#;
        assert_eq!(super::parse_pegi_from_release_dates(body), Some(12));
    }

    #[test]
    fn pegi_maps_gr_k_suffix() {
        assert_eq!(super::map_country_cert_to_pegi("GR", "K"), Some(3));
        assert_eq!(super::map_country_cert_to_pegi("GR", "K-12"), Some(12));
        assert_eq!(super::map_country_cert_to_pegi("GR", "K-8"), Some(12));
        assert_eq!(super::map_country_cert_to_pegi("GR", "K-15"), Some(16));
        assert_eq!(super::map_country_cert_to_pegi("GR", "K--1"), None);
        assert_eq!(super::map_country_cert_to_pegi("GR", "18"), Some(18));
    }

    #[test]
    fn pegi_maps_us_tv_content_ratings() {
        assert_eq!(super::map_country_cert_to_pegi("US", "tv-y"), Some(3));
        assert_eq!(super::map_country_cert_to_pegi("US", "TV-G"), Some(3));
        assert_eq!(super::map_country_cert_to_pegi("US", "TV-Y7"), Some(7));
        assert_eq!(super::map_country_cert_to_pegi("US", "TV-Y7-FV"), Some(7));
        assert_eq!(super::map_country_cert_to_pegi("US", "TV-PG"), Some(12));
        assert_eq!(super::map_country_cert_to_pegi("US", "TV-14"), Some(16));
        assert_eq!(super::map_country_cert_to_pegi("US", "TV-MA"), Some(18));
        let body = r#"{"results":[{"iso_3166_1":"US","rating":"TV-14"}]}"#;
        assert_eq!(super::parse_pegi_from_content_ratings(body), Some(16));
    }

    #[test]
    fn tv_content_ratings_prefer_gr() {
        let body = r#"{"results":[
          {"iso_3166_1":"US","rating":"PG-13"},
          {"iso_3166_1":"GR","rating":"12"}
        ]}"#;
        assert_eq!(super::parse_pegi_from_content_ratings(body), Some(12));
    }

    #[test]
    fn watch_providers_body_returns_empty_when_region_missing() {
        let body = r#"{"id":949,"results":{"GR":{"link":"https://example","flatrate":[]}}}"#;
        let payload =
            super::parse_watch_providers_body(body, "DE").expect("missing region is empty");
        assert_eq!(payload.providers.len(), 0);
        assert!(payload.tmdb_watch_url.is_none());
    }

    #[test]
    fn watch_providers_body_omits_rent_and_buy() {
        let body = r#"{
          "id": 949,
          "results": {
            "GR": {
              "link": "https://www.themoviedb.org/movie/949-watch?locale=GR",
              "flatrate": [{"logo_path": "/netflix.jpg","provider_id":8,"provider_name":"Netflix","display_priority":1}],
              "rent": [{"logo_path": "/apple.jpg","provider_id":2,"provider_name":"Apple TV","display_priority":4}],
              "buy": [{"logo_path": "/amazon.jpg","provider_id":9,"provider_name":"Amazon","display_priority":5}],
              "ads": [{"logo_path": "/ads.jpg","provider_id":300,"provider_name":"Freevee","display_priority":20}],
              "free": []
            }
          }
        }"#;
        let payload = super::parse_watch_providers_body(body, "GR").expect("payload");
        assert_eq!(payload.providers.len(), 2);
        assert!(payload
            .providers
            .iter()
            .all(|offer| offer.name == "Netflix" || offer.name == "Freevee"));
        assert_eq!(
            payload.tmdb_watch_url.as_deref(),
            Some("https://www.themoviedb.org/movie/949-watch?locale=GR")
        );
    }

    async fn spawn_watch_providers_fake() -> (String, Arc<Mutex<Vec<Hit>>>) {
        let hits = Arc::new(Mutex::new(Vec::new()));
        let state = FakeState {
            hits: hits.clone(),
            fail_search: false,
            delay: None,
            unauthorized: false,
        };
        let app = Router::new()
            .route("/movie/{id}/watch/providers", get(watch_providers_movie))
            .route("/tv/{id}/watch/providers", get(watch_providers_tv))
            .route("/watch/providers/movie", get(watch_providers_movie_catalog))
            .route("/provider-logo.jpg", get(poster))
            .with_state(state);
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let addr = listener.local_addr().expect("addr");
        tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });
        (format!("http://{addr}"), hits)
    }

    async fn watch_providers_movie(State(state): State<FakeState>, request: Request) -> Response {
        record_hit(&state, &request);
        let body = r#"{
          "id": 949,
          "results": {
            "GR": {
              "link": "https://www.themoviedb.org/movie/949-watch?locale=GR",
              "flatrate": [{"logo_path": "/provider-logo.jpg","provider_id":8,"provider_name":"Netflix","display_priority":1}],
              "rent": [{"provider_id": 2, "provider_name": "Apple TV"}]
            },
            "US": {
              "link": "https://www.themoviedb.org/movie/949-watch?locale=US",
              "flatrate": [{"logo_path": "/provider-logo.jpg","provider_id": 384,"provider_name":"HBO Max","display_priority": 2}]
            }
          }
        }"#;
        (
            StatusCode::OK,
            [(header::CONTENT_TYPE, "application/json")],
            Body::from(body),
        )
            .into_response()
    }

    async fn watch_providers_tv(State(state): State<FakeState>, request: Request) -> Response {
        record_hit(&state, &request);
        let body = r#"{"id":136315,"results":{"GR":{"link":"https://www.themoviedb.org/tv/136315/watch?locale=GR","flatrate":[]}}}"#;
        (
            StatusCode::OK,
            [(header::CONTENT_TYPE, "application/json")],
            Body::from(body),
        )
            .into_response()
    }

    async fn watch_providers_movie_catalog(
        State(state): State<FakeState>,
        request: Request,
    ) -> Response {
        record_hit(&state, &request);
        let body = r#"{"results":[{"provider_id":8,"provider_name":"Netflix"},{"provider_id":531,"provider_name":"Cosmote TV"}]}"#;
        (
            StatusCode::OK,
            [(header::CONTENT_TYPE, "application/json")],
            Body::from(body),
        )
            .into_response()
    }

    fn record_hit(state: &FakeState, request: &Request) {
        state.hits.lock().expect("hits").push(Hit {
            path: request.uri().to_string(),
            authorization: request
                .headers()
                .get(header::AUTHORIZATION)
                .and_then(|value| value.to_str().ok())
                .map(str::to_string),
        });
    }

    #[tokio::test]
    async fn watch_providers_fetches_use_bearer_and_skip_rent() {
        let (base, hits) = spawn_watch_providers_fake().await;
        let client = TmdbClient::with_bases(&base, &base, Some("header-key".into()));
        let payload = client
            .fetch_movie_watch_providers(949, "GR")
            .await
            .expect("payload");
        assert_eq!(payload.providers.len(), 1);
        assert_eq!(payload.providers[0].name, "Netflix");
        let recorded = hits.lock().expect("hits");
        assert_eq!(recorded.len(), 1);
        assert_eq!(
            recorded[0].authorization.as_deref(),
            Some("Bearer header-key")
        );
        assert!(recorded[0].path.contains("/movie/949/watch/providers"));
    }

    #[tokio::test]
    async fn watch_providers_catalog_lists_gr_movie_providers() {
        let (base, hits) = spawn_watch_providers_fake().await;
        let client = TmdbClient::with_bases(&base, &base, Some("header-key".into()));
        let list = client
            .fetch_movie_watch_providers_catalog("GR")
            .await
            .expect("list");
        assert_eq!(list.len(), 2);
        assert!(hits.lock().expect("hits")[0]
            .path
            .contains("watch_region=GR"));
    }

    #[tokio::test]
    async fn tv_search_without_results_returns_no_poster() {
        let (base, hits) = spawn_fake_tv(false).await;
        let client = TmdbClient::with_bases(&base, &base, Some("header-key".into()));
        assert!(client.fetch_show_poster("Unknown Show").await.is_none());
        let hits = hits.lock().expect("hits");
        assert_eq!(hits.len(), 1);
        assert!(hits[0].path.starts_with("/search/tv"));
    }
}
