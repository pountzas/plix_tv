use std::collections::HashSet;

use super::provider::{ChannelCatalogEntry, GreekFreeTvProviderError};
use super::source::GreekFreeTvSource;

const ALPHA_SERIES_URL: &str = "https://www.alphatv.gr/shows/";
const ALPHA_SITE: &str = "https://www.alphatv.gr";

pub async fn fetch_alpha_catalog(
    source: &dyn GreekFreeTvSource,
) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let bytes = source.fetch(ALPHA_SERIES_URL).await?;
    let html = std::str::from_utf8(&bytes)
        .map_err(|err| GreekFreeTvProviderError::Parse(format!("alpha series UTF-8: {err}")))?;
    Ok(parse_alpha_series_html(html))
}

fn parse_alpha_series_html(html: &str) -> Vec<ChannelCatalogEntry> {
    let mut seen = HashSet::new();
    let mut entries = Vec::new();
    for (url, title) in extract_series_links(html) {
        if !seen.insert(url.clone()) {
            continue;
        }
        if title.is_empty() {
            continue;
        }
        entries.push(ChannelCatalogEntry {
            channel_id: "alpha".to_string(),
            title,
            official_page_url: url,
            poster_source_url: None,
            poster_image_id: None,
        });
    }
    entries
}

fn extract_series_links(html: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let mut search_from = 0;
    while let Some(href_start) = html[search_from..].find("href=\"") {
        let href_abs = search_from + href_start + 6;
        let Some(href_end_rel) = html[href_abs..].find('"') else {
            break;
        };
        let href = &html[href_abs..href_abs + href_end_rel];
        let after_href = href_abs + href_end_rel + 1;
        search_from = after_href;
        let Some(official_url) = normalize_alpha_series_url(href) else {
            continue;
        };
        let title = link_inner_text_after(html, after_href);
        out.push((official_url, title));
    }
    out
}

fn normalize_alpha_series_url(href: &str) -> Option<String> {
    let path = if let Some(rest) = href.strip_prefix(ALPHA_SITE) {
        rest
    } else {
        href
    };
    if !path.starts_with("/shows/") {
        return None;
    }
    if path == "/shows/" || path.ends_with("/live/") {
        return None;
    }
    if !path.contains("/episodes/") && !path.ends_with("/episodes/") {
        return None;
    }
    let canonical = if path.ends_with('/') {
        path.to_string()
    } else {
        format!("{path}/")
    };
    Some(format!("{ALPHA_SITE}{canonical}"))
}

fn link_inner_text_after(html: &str, from: usize) -> String {
    let slice = &html[from..];
    let Some(gt) = slice.find('>') else {
        return String::new();
    };
    let Some(end) = slice[gt + 1..].find("</a>") else {
        return String::new();
    };
    let text = &slice[gt + 1..gt + 1 + end];
    collapse_ws(&strip_tags(text))
}

fn strip_tags(raw: &str) -> String {
    let mut out = String::new();
    let mut in_tag = false;
    for ch in raw.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out
}

fn collapse_ws(raw: &str) -> String {
    raw.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use super::parse_alpha_series_html;

    #[test]
    fn parse_alpha_fixture_series_links() {
        let html = include_str!("../../tests/fixtures/greek_free_tv/alpha_series.html");
        let entries = parse_alpha_series_html(html);
        assert_eq!(entries.len(), 2);
        assert!(entries[0].official_page_url.contains("agios-erotas"));
        assert_eq!(entries[1].title, "Navy Officers");
    }
}
