use super::catalog_parse::{parse_fixture_catalog_html, parse_official_link_catalog};
use super::html_fetch::GreekFreeTvHtmlFetcher;
use super::provider::{ChannelCatalogEntry, GreekFreeTvProviderError};

pub const CATALOG_URL: &str = "https://www.star.gr/tv/";

#[must_use]
pub fn star_login_wall_detected(html: &str, parsed_catalog_item_count: usize) -> bool {
    if html.contains("data-login-required=\"true\"") {
        return true;
    }
    if parsed_catalog_item_count == 0 && login_form_present(html) {
        return true;
    }
    false
}

fn login_form_present(html: &str) -> bool {
    let lower = html.to_lowercase();
    lower.contains("<form") && lower.contains("password")
}

fn accept_star_url(url: &str) -> bool {
    let lower = url.to_lowercase();
    if !lower.starts_with("https://www.star.gr/tv/") {
        return false;
    }
    if lower.contains("/login") || lower.contains("/account") {
        return false;
    }
    let path = lower
        .strip_prefix("https://www.star.gr")
        .unwrap_or("")
        .trim_end_matches('/');
    path == "/tv"
}

fn fetch_failed_as_login_wall(err: &GreekFreeTvProviderError) -> bool {
    match err {
        GreekFreeTvProviderError::FetchFailed { detail, .. } => {
            detail.contains("HTTP 401") || detail.contains("HTTP 403")
        }
        _ => false,
    }
}

pub fn fetch_star_catalog(
    fetcher: &dyn GreekFreeTvHtmlFetcher,
) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
    let html = match fetcher.fetch_text(CATALOG_URL) {
        Ok(html) => html,
        Err(err) if fetch_failed_as_login_wall(&err) => return Ok(Vec::new()),
        Err(err) => return Err(err),
    };
    let entries = if let Ok(entries) = parse_fixture_catalog_html(&html, "star") {
        entries
    } else {
        parse_official_link_catalog(&html, "star", "https://www.star.gr/tv/", accept_star_url)
    };
    if star_login_wall_detected(&html, entries.len()) {
        return Ok(Vec::new());
    }
    Ok(entries)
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

    #[test]
    fn mention_of_login_in_body_does_not_clear_parsed_catalog() {
        let html = format!(r"<html><body><p>login</p>{FIXTURE}</body></html>");
        let fetcher =
            MapGreekFreeTvHtmlFetcher::new(HashMap::from([(CATALOG_URL.to_string(), html)]));
        let entries = fetch_star_catalog(&fetcher).expect("catalog");
        assert_eq!(entries.len(), 1);
    }

    #[test]
    fn parses_official_link_catalog_from_realistic_html() {
        let html = r#"<html><body>
<a href="https://www.star.gr/tv/">Home</a>
<a href="https://www.star.gr/tv/series/10001-first-dates/">First Dates</a>
</body></html>"#;
        let fetcher = MapGreekFreeTvHtmlFetcher::new(HashMap::from([(
            CATALOG_URL.to_string(),
            html.to_string(),
        )]));
        let entries = fetch_star_catalog(&fetcher).expect("catalog");
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].title, "10001 first dates");
    }
}
