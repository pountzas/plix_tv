use serde::Deserialize;
use thiserror::Error;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MetadataMatch {
    pub title: String,
    pub year: Option<u16>,
    pub poster_bytes_url: String,
}

#[derive(Debug, Error)]
pub enum MetadataError {
    #[error("metadata lookup failed: {0}")]
    LookupFailed(String),
}

pub trait MetadataProvider {
    fn find_movie(
        &self,
        title: &str,
        year: Option<u16>,
    ) -> Result<Option<MetadataMatch>, MetadataError>;
}

pub struct FakeMetadataProvider {
    pub title: String,
    pub poster_url: String,
}

impl MetadataProvider for FakeMetadataProvider {
    fn find_movie(
        &self,
        title: &str,
        year: Option<u16>,
    ) -> Result<Option<MetadataMatch>, MetadataError> {
        if title != self.title {
            return Ok(None);
        }
        Ok(Some(MetadataMatch {
            title: self.title.clone(),
            year,
            poster_bytes_url: self.poster_url.clone(),
        }))
    }
}

/// TMDB movie search. `fetch` returns response bytes so tests never hit the network.
/// Callers pass the API key; this type does not read the environment.
pub struct TmdbMetadataProvider<F> {
    api_key: String,
    fetch: F,
}

impl<F> TmdbMetadataProvider<F>
where
    F: Fn(&str) -> Result<Vec<u8>, MetadataError>,
{
    pub fn new(api_key: impl Into<String>, fetch: F) -> Self {
        Self {
            api_key: api_key.into(),
            fetch,
        }
    }
}

impl<F> MetadataProvider for TmdbMetadataProvider<F>
where
    F: Fn(&str) -> Result<Vec<u8>, MetadataError>,
{
    fn find_movie(
        &self,
        title: &str,
        year: Option<u16>,
    ) -> Result<Option<MetadataMatch>, MetadataError> {
        if self.api_key.is_empty() {
            return Err(MetadataError::LookupFailed("missing TMDB API key".into()));
        }

        let mut url = format!(
            "https://api.themoviedb.org/3/search/movie?query={}&api_key={}",
            encode_query(title),
            encode_query(&self.api_key),
        );
        if let Some(year) = year {
            url.push_str(&format!("&year={year}"));
        }

        let bytes = (self.fetch)(&url)?;
        let parsed: TmdbSearchResponse = serde_json::from_slice(&bytes).map_err(|err| {
            MetadataError::LookupFailed(format!("invalid TMDB search JSON: {err}"))
        })?;
        let Some(hit) = parsed.results.into_iter().next() else {
            return Ok(None);
        };
        let Some(poster_path) = hit.poster_path else {
            return Ok(None);
        };

        Ok(Some(MetadataMatch {
            title: hit.title,
            year: year_from_release_date(hit.release_date.as_deref()).or(year),
            poster_bytes_url: format!("https://image.tmdb.org/t/p/w342{poster_path}"),
        }))
    }
}

#[derive(Deserialize)]
struct TmdbSearchResponse {
    results: Vec<TmdbSearchHit>,
}

#[derive(Deserialize)]
struct TmdbSearchHit {
    title: String,
    release_date: Option<String>,
    poster_path: Option<String>,
}

fn year_from_release_date(release_date: Option<&str>) -> Option<u16> {
    let date = release_date?;
    date.get(..4)?.parse().ok()
}

fn encode_query(value: &str) -> String {
    let mut out = String::new();
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{byte:02X}")),
        }
    }
    out
}
