//! ERTFLIX catalog adapter (fixture-driven in CI; no stream extraction).

use std::path::Path;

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

/// Loads the ERTFLIX catalog from `PLIX_ERTFLIX_CATALOG_FIXTURE` when set (tests and local fixtures).
pub fn fetch_ertflix_catalog() -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let Some(path) = std::env::var_os("PLIX_ERTFLIX_CATALOG_FIXTURE") else {
        log::debug!("ertflix catalog: PLIX_ERTFLIX_CATALOG_FIXTURE unset; skipping live fetch");
        return Ok(Vec::new());
    };
    load_fixture(Path::new(&path))
}

fn load_fixture(path: &Path) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let bytes = std::fs::read(path).map_err(|err| {
        GreekFreeTvProviderError::NotImplemented(format!(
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
        GreekFreeTvProviderError::NotImplemented(format!("ertflix fixture json: {err}"))
    })?;
    Ok(file
        .entries
        .into_iter()
        .map(|entry| ChannelCatalogEntry {
            channel_id: CHANNEL_ID.to_string(),
            title: entry.title,
            official_page_url: entry.official_page_url,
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
    fn fetch_ertflix_catalog_reads_fixture_env() {
        let path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures/greek_free_tv/ertflix_catalog.json");
        unsafe {
            std::env::set_var("PLIX_ERTFLIX_CATALOG_FIXTURE", path.display().to_string());
        }
        let rows = fetch_ertflix_catalog().expect("load fixture");
        unsafe {
            std::env::remove_var("PLIX_ERTFLIX_CATALOG_FIXTURE");
        }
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
}
