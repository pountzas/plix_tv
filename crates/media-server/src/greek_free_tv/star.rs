use super::catalog_parse::{parse_fixture_catalog_html, parse_official_link_catalog};
use super::html_fetch::GreekFreeTvHtmlFetcher;
use super::provider::{ChannelCatalogEntry, GreekFreeTvProviderError};

pub const CATALOG_URL: &str = "https://www.star.gr/tv/";

#[must_use]
pub fn star_login_wall_detected(html: &str) -> bool {
    let lower = html.to_ascii_lowercase();
    [
        "σύνδεση",
        "login",
        "sign in",
        "data-login-required=\"true\"",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

fn accept_star_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.starts_with("https://www.star.gr/tv/")
        && !lower.contains("/login")
        && !lower.contains("/account")
}

pub fn fetch_star_catalog(
    fetcher: &dyn GreekFreeTvHtmlFetcher,
) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let html = fetcher.fetch_text(CATALOG_URL)?;
    if star_login_wall_detected(&html) {
        return Ok(Vec::new());
    }
    if let Ok(entries) = parse_fixture_catalog_html(&html, "star") {
        return Ok(entries);
    }
    Ok(parse_official_link_catalog(
        &html,
        "star",
        "https://www.star.gr/tv/",
        accept_star_url,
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
{"items":[{"title":"First Dates","url":"https://www.star.gr/tv/series/10001-first-dates/","poster":"https://example.test/star.jpg"}]}
</script>
</body></html>"#;

    #[test]
    fn parses_fixture_catalog_with_poster_id() {
        let fetcher = MapGreekFreeTvHtmlFetcher::new(HashMap::from([(
            CATALOG_URL.to_string(),
            FIXTURE.to_string(),
        )]));
        let entries = fetch_star_catalog(&fetcher).expect("catalog");
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].title, "First Dates");
        assert!(entries[0].poster_image_id.is_some());
    }

    #[test]
    fn login_wall_fixture_yields_empty_catalog() {
        let html = r#"<html><body><div data-login-required="true">Σύνδεση</div></body></html>"#;
        let fetcher = MapGreekFreeTvHtmlFetcher::new(HashMap::from([(
            CATALOG_URL.to_string(),
            html.to_string(),
        )]));
        let entries = fetch_star_catalog(&fetcher).expect("catalog");
        assert_eq!(entries, [] as [ChannelCatalogEntry; 0]);
    }
}
