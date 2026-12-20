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
    let lower = url.to_ascii_lowercase();
    lower.starts_with("https://www.antenna.gr/webtv/") && !is_ant1_plus_url(&lower)
}

pub fn fetch_ant1_catalog(
    fetcher: &dyn GreekFreeTvHtmlFetcher,
) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let html = fetcher.fetch_text(CATALOG_URL)?;
    if let Ok(entries) = parse_fixture_catalog_html(&html, "ant1") {
        return Ok(entries
            .into_iter()
            .filter(|entry| !is_ant1_plus_url(&entry.official_page_url))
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
