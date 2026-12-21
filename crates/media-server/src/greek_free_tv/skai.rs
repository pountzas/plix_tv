use super::catalog_parse::{parse_fixture_catalog_html, parse_official_link_catalog};
use super::html_fetch::GreekFreeTvHtmlFetcher;
use super::provider::{ChannelCatalogEntry, GreekFreeTvProviderError};

pub const CATALOG_URL: &str = "https://www.skai.gr/tv/";

fn accept_skai_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.starts_with("https://www.skai.gr/tv/") && lower.len() > "https://www.skai.gr/tv/".len()
}

pub fn fetch_skai_catalog(
    fetcher: &dyn GreekFreeTvHtmlFetcher,
) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let html = fetcher.fetch_text(CATALOG_URL)?;
    if let Ok(entries) = parse_fixture_catalog_html(&html, "skai") {
        return Ok(entries);
    }
    Ok(parse_official_link_catalog(
        &html,
        "skai",
        "https://www.skai.gr/tv/",
        accept_skai_url,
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
{"items":[{"title":"Καλημέρα","url":"https://www.skai.gr/tv/show/kalimera/episode/1","poster":"https://example.test/skai.jpg"}]}
</script>
</body></html>"#;

    #[test]
    fn parses_skai_fixture_episode() {
        let fetcher = MapGreekFreeTvHtmlFetcher::new(HashMap::from([(
            CATALOG_URL.to_string(),
            FIXTURE.to_string(),
        )]));
        let entries = fetch_skai_catalog(&fetcher).expect("catalog");
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].channel_id, "skai");
        assert!(entries[0].poster_image_id.is_some());
    }
}
