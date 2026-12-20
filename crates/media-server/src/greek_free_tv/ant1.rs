use super::catalog_parse::{parse_fixture_catalog_html, parse_official_link_catalog};
use super::html_fetch::GreekFreeTvHtmlFetcher;
use super::provider::{ChannelCatalogEntry, GreekFreeTvProviderError};

pub const CATALOG_URL: &str = "https://www.antenna.gr/webtv/";

#[must_use]
pub fn is_ant1_plus_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.contains("ant1plus")
        || lower.contains("antenna.gr/plus")
        || lower.contains("/ant1-plus")
        || lower.contains("plus.antenna")
}

fn accept_ant1_free_webtv_url(url: &str) -> bool {
    let lower = url.to_lowercase();
    if !lower.starts_with("https://www.antenna.gr/webtv/") {
        return false;
    }
    if is_ant1_plus_url(&lower) {
        return false;
    }
    let path = lower
        .strip_prefix("https://www.antenna.gr")
        .unwrap_or("")
        .trim_end_matches('/');
    if path == "/webtv" {
        return false;
    }
    true
}

pub fn fetch_ant1_catalog(
    fetcher: &dyn GreekFreeTvHtmlFetcher,
) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let html = fetcher.fetch_text(CATALOG_URL)?;
    if let Ok(entries) = parse_fixture_catalog_html(&html, "ant1") {
        return Ok(entries
            .into_iter()
            .filter(|entry| accept_ant1_free_webtv_url(&entry.official_page_url))
            .collect());
    }
    Ok(parse_official_link_catalog(
        &html,
        "ant1",
        "https://www.antenna.gr/webtv/",
        accept_ant1_free_webtv_url,
    ))
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;

    use super::*;
    use crate::greek_free_tv::html_fetch::MapGreekFreeTvHtmlFetcher;

    const FIXTURE: &str = r#"
<html><body>
<script type="application/json" id="plix-greek-free-tv-catalog">
{"items":[
  {"title":"Free episode","url":"https://www.antenna.gr/webtv/show/1/episode/2"},
  {"title":"Plus gated","url":"https://www.antenna.gr/ant1plus/show/secret"}
]}
</script>
</body></html>"#;

    #[test]
    fn parses_official_link_catalog_from_realistic_html() {
        let html = r#"<html><body>
<a href="https://www.antenna.gr/webtv/">Home</a>
<a href="https://www.antenna.gr/webtv/show/1/episode/2">Episode</a>
</body></html>"#;
        let fetcher = MapGreekFreeTvHtmlFetcher::new(HashMap::from([(
            CATALOG_URL.to_string(),
            html.to_string(),
        )]));
        let entries = fetch_ant1_catalog(&fetcher).expect("catalog");
        assert_eq!(entries.len(), 1);
        assert_eq!(
            entries[0].official_page_url,
            "https://www.antenna.gr/webtv/show/1/episode/2"
        );
    }

    #[test]
    fn filters_ant1_plus_fixture_rows() {
        let fetcher = MapGreekFreeTvHtmlFetcher::new(HashMap::from([(
            CATALOG_URL.to_string(),
            FIXTURE.to_string(),
        )]));
        let entries = fetch_ant1_catalog(&fetcher).expect("catalog");
        assert_eq!(entries.len(), 1);
        assert_eq!(
            entries[0].official_page_url,
            "https://www.antenna.gr/webtv/show/1/episode/2"
        );
    }
}
