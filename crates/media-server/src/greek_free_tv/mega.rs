use std::collections::HashSet;

use serde::Deserialize;

use super::provider::{ChannelCatalogEntry, GreekFreeTvProviderError};
use super::source::GreekFreeTvSource;

const MEGA_WP_BASE: &str = "https://www.megatv.com/wp-json/wp/v2/";
const MEGA_COLLECTIONS: &[&str] = &["tvshows", "etvshows", "gtvshows", "ekpompes", "tvmovies"];

#[derive(Debug, Deserialize)]
struct WpPost {
    link: String,
    title: WpRendered,
    #[serde(default)]
    jetpack_featured_media_url: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WpRendered {
    rendered: String,
}

pub async fn fetch_mega_catalog(
    source: &dyn GreekFreeTvSource,
) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let mut seen = HashSet::new();
    let mut entries = Vec::new();
    for collection in MEGA_COLLECTIONS {
        let url = format!("{MEGA_WP_BASE}{collection}?per_page=100");
        let bytes = source.fetch(&url).await?;
        let posts: Vec<WpPost> = serde_json::from_slice(&bytes).map_err(|err| {
            GreekFreeTvProviderError::Parse(format!("mega {collection} JSON: {err}"))
        })?;
        for post in posts {
            if !post.link.starts_with("https://www.megatv.com/") {
                continue;
            }
            if !seen.insert(post.link.clone()) {
                continue;
            }
            let title = decode_wp_rendered(&post.title.rendered);
            if title.is_empty() {
                continue;
            }
            entries.push(ChannelCatalogEntry {
                channel_id: "mega".to_string(),
                title,
                official_page_url: post.link,
                poster_source_url: post
                    .jetpack_featured_media_url
                    .filter(|u| u.starts_with("https://")),
                poster_image_id: None,
            });
        }
    }
    Ok(entries)
}

fn decode_wp_rendered(raw: &str) -> String {
    let mut out = String::new();
    let mut in_tag = false;
    for ch in raw.trim().chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out.replace("&amp;", "&")
        .replace("&#039;", "'")
        .replace("&quot;", "\"")
        .trim()
        .to_string()
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;
    use std::sync::Arc;

    use super::fetch_mega_catalog;
    use crate::greek_free_tv::source::FixtureGreekFreeTvSource;

    #[tokio::test]
    async fn mega_fixture_wp_rest_merges_collections() {
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/greek_free_tv");
        let source = Arc::new(
            FixtureGreekFreeTvSource::new()
                .map_exact(
                    "https://www.megatv.com/wp-json/wp/v2/tvshows?per_page=100",
                    dir.join("mega_tvshows.json"),
                )
                .map_exact(
                    "https://www.megatv.com/wp-json/wp/v2/etvshows?per_page=100",
                    dir.join("mega_etvshows.json"),
                )
                .map_prefix(
                    "https://www.megatv.com/wp-json/wp/v2/gtvshows",
                    dir.join("mega_empty.json"),
                )
                .map_prefix(
                    "https://www.megatv.com/wp-json/wp/v2/ekpompes",
                    dir.join("mega_empty.json"),
                )
                .map_prefix(
                    "https://www.megatv.com/wp-json/wp/v2/tvmovies",
                    dir.join("mega_empty.json"),
                ),
        );
        let entries = fetch_mega_catalog(source.as_ref())
            .await
            .expect("mega catalog");
        assert_eq!(entries.len(), 3);
        assert!(entries.iter().any(|row| row.title == "Family Farm"));
        assert!(entries.iter().any(|row| row.poster_source_url.is_some()));
    }
}
