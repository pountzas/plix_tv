use serde::Deserialize;

#[derive(Debug, Deserialize)]
pub struct RegionQuery {
    #[serde(default)]
    pub region: Option<String>,
}

/// Returns whether Greek free TV libraries and catalog rows should be visible.
#[must_use]
pub fn greek_catalog_visible(region: Option<&str>) -> bool {
    match region.map(str::trim).filter(|value| !value.is_empty()) {
        None => true,
        Some(value) if value.eq_ignore_ascii_case("GR") => true,
        Some(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::greek_catalog_visible;

    #[test]
    fn omitted_or_gr_is_visible() {
        assert!(greek_catalog_visible(None));
        assert!(greek_catalog_visible(Some("GR")));
        assert!(greek_catalog_visible(Some("gr")));
    }

    #[test]
    fn other_regions_hide_catalog() {
        assert!(!greek_catalog_visible(Some("US")));
        assert!(!greek_catalog_visible(Some("DE")));
    }
}
