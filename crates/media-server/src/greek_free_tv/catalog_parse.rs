use serde::Deserialize;
use sha2::{Digest, Sha256};

use super::provider::{ChannelCatalogEntry, GreekFreeTvProviderError};

#[derive(Debug, Deserialize)]
struct FixtureCatalogPayload {
    items: Vec<FixtureCatalogItem>,
}

#[derive(Debug, Deserialize)]
struct FixtureCatalogItem {
    title: String,
    url: String,
    #[serde(default)]
    poster: Option<String>,
}

#[must_use]
pub fn poster_image_id_from_url(url: &str) -> Option<String> {
    if url.trim().is_empty() {
        return None;
    }
    let digest = Sha256::digest(url.as_bytes());
    Some(format!("gftv-{}", &hex::encode(digest)[..16]))
}

pub fn parse_fixture_catalog_html(
    html: &str,
    channel_id: &str,
) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let json = extract_fixture_json(html).ok_or_else(|| GreekFreeTvProviderError::ParseFailed {
        channel_id: channel_id.to_string(),
        detail: "missing plix fixture catalog json".to_string(),
    })?;
    let payload: FixtureCatalogPayload =
        serde_json::from_str(&json).map_err(|err| GreekFreeTvProviderError::ParseFailed {
            channel_id: channel_id.to_string(),
            detail: err.to_string(),
        })?;
    Ok(payload
        .items
        .into_iter()
        .map(|item| ChannelCatalogEntry {
            channel_id: channel_id.to_string(),
            title: item.title,
            official_page_url: item.url,
            poster_source_url: item.poster.clone(),
            poster_image_id: item.poster.as_deref().and_then(poster_image_id_from_url),
        })
        .collect())
}

fn extract_fixture_json(html: &str) -> Option<String> {
    const OPEN: &str = r#"<script type="application/json" id="plix-greek-free-tv-catalog">"#;
    let start = html.find(OPEN)?;
    let rest = &html[start + OPEN.len()..];
    let end = rest.find("</script>")?;
    Some(rest[..end].trim().to_string())
}

pub fn parse_official_link_catalog(
    html: &str,
    channel_id: &str,
    url_prefix: &str,
    accept_url: fn(&str) -> bool,
) -> Vec<ChannelCatalogEntry> {
    let mut seen = std::collections::HashSet::new();
    let mut entries = Vec::new();
    let mut cursor = 0usize;
    while let Some(href_at) = html[cursor..].find("href=\"") {
        let href_start = cursor + href_at + 6;
        let Some(rel_end) = html[href_start..].find('"') else {
            break;
        };
        let href = &html[href_start..href_start + rel_end];
        cursor = href_start + rel_end;
        let official = normalize_href(href, url_prefix);
        if !official.starts_with(url_prefix) || !accept_url(&official) {
            continue;
        }
        if !seen.insert(official.clone()) {
            continue;
        }
        let title = title_from_url(&official);
        entries.push(ChannelCatalogEntry {
            channel_id: channel_id.to_string(),
            title,
            official_page_url: official,
            poster_source_url: None,
            poster_image_id: None,
        });
    }
    entries
}

fn normalize_href(href: &str, url_prefix: &str) -> String {
    if href.contains("://") {
        return href.to_string();
    }
    if href.starts_with("//") {
        return format!("https:{href}");
    }
    if href.starts_with('/') {
        let origin = url_prefix.find("://").map_or(url_prefix, |scheme_end| {
            let rest = &url_prefix[scheme_end + 3..];
            rest.find('/')
                .map_or(url_prefix, |path| &url_prefix[..scheme_end + 3 + path])
        });
        return format!("{origin}{href}");
    }
    href.to_string()
}

fn title_from_url(url: &str) -> String {
    let path_only = url.split(&['?', '#'][..]).next().unwrap_or(url);
    path_only
        .rsplit('/')
        .find(|segment| !segment.is_empty())
        .unwrap_or("Episode")
        .replace('-', " ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_official_link_catalog_skips_root_and_query_fragments_in_title() {
        let html = r#"<a href="https://www.antenna.gr/webtv/">Root</a>
<a href="https://www.antenna.gr/webtv/show/1/episode/2?autoplay=1#play">Episode</a>"#;
        let entries =
            parse_official_link_catalog(html, "ant1", "https://www.antenna.gr/webtv/", |url| {
                url.starts_with("https://www.antenna.gr/webtv/")
                    && url != "https://www.antenna.gr/webtv/"
            });
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].title, "2");
        assert_eq!(
            entries[0].official_page_url,
            "https://www.antenna.gr/webtv/show/1/episode/2?autoplay=1#play"
        );
    }

    #[test]
    fn title_from_url_strips_query_and_fragment() {
        assert_eq!(
            title_from_url("https://example.test/show/name?x=1#frag"),
            "name"
        );
    }
}
