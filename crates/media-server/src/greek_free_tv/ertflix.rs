//! ERTFLIX catalog adapter (fixture-driven in CI; live API deferred in Wave 1b).

use std::path::{Path, PathBuf};

use serde::Deserialize;

use super::provider::{ChannelCatalogEntry, GreekFreeTvProviderError};

#[derive(Debug, Deserialize)]
struct ErtflixFixtureFile {
    entries: Vec<ErtflixFixtureEntry>,
}

#[derive(Debug, Deserialize)]
struct ErtflixFixtureEntry {
    title: String,
    #[serde(rename = "officialPageUrl")]
    official_page_url: String,
    #[serde(rename = "posterImageId")]
    poster_image_id: Option<String>,
}

pub const CHANNEL_ID: &str = "ertflix";

/// Injectable catalog source for ERTFLIX (fixtures in tests; deferred live fetch in production).
pub trait ErtflixCatalogSource: Send + Sync {
    fn fetch_catalog(&self) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError>;
}

/// Live ERTFLIX catalog HTTP fetch is not implemented yet; returns an empty catalog.
pub struct DeferredErtflixCatalogSource;

impl ErtflixCatalogSource for DeferredErtflixCatalogSource {
    fn fetch_catalog(&self) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
        log::debug!("ertflix: live catalog fetch deferred (Wave 1b); returning empty catalog");
        Ok(Vec::new())
    }
}

pub struct FixtureFileErtflixCatalogSource {
    path: PathBuf,
}

impl FixtureFileErtflixCatalogSource {
    #[must_use]
    pub fn new(path: impl Into<PathBuf>) -> Self {
        Self { path: path.into() }
    }
}

impl ErtflixCatalogSource for FixtureFileErtflixCatalogSource {
    fn fetch_catalog(&self) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
        load_fixture(&self.path)
    }
}

fn load_fixture(path: &Path) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let bytes = std::fs::read(path).map_err(|err| {
        GreekFreeTvProviderError::FetchFailed(format!(
            "ertflix fixture read {}: {err}",
            path.display()
        ))
    })?;
    parse_fixture_bytes(&bytes)
}

pub fn parse_fixture_bytes(
    bytes: &[u8],
) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let file: ErtflixFixtureFile = serde_json::from_slice(bytes).map_err(|err| {
        GreekFreeTvProviderError::FetchFailed(format!("ertflix fixture json: {err}"))
    })?;
    Ok(file
        .entries
        .into_iter()
        .map(|entry| ChannelCatalogEntry {
            channel_id: CHANNEL_ID.to_string(),
            title: entry.title,
            official_page_url: entry.official_page_url,
            poster_source_url: None,
            poster_image_id: entry.poster_image_id,
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"{
      "entries": [
        {
          "title": "Demo",
          "officialPageUrl": "https://www.ertflix.gr/en/vod/demo",
          "posterImageId": "ertflix:demo"
        }
      ]
    }"#;

    #[test]
    fn checked_in_fixture_parses_two_entries() {
        let path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures/greek_free_tv/ertflix_catalog.json");
        let source = FixtureFileErtflixCatalogSource::new(path);
        let rows = source.fetch_catalog().expect("parse");
        assert_eq!(rows.len(), 2);
    }

    #[test]
    fn parse_fixture_bytes_maps_entries() {
        let rows = parse_fixture_bytes(SAMPLE.as_bytes()).expect("parse");
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].channel_id, "ertflix");
        assert_eq!(rows[0].title, "Demo");
        assert_eq!(
            rows[0].official_page_url,
            "https://www.ertflix.gr/en/vod/demo"
        );
        assert_eq!(rows[0].poster_image_id.as_deref(), Some("ertflix:demo"));
    }

    #[test]
    fn deferred_source_returns_empty_catalog() {
        let rows = DeferredErtflixCatalogSource.fetch_catalog().expect("ok");
        assert_eq!(rows.len(), 0);
    }
}
