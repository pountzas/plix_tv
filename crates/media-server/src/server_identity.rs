const MDNS_FALLBACK_NAME: &str = "Plix";

/// Display name shared by mDNS advertisement and `GET /api/server` (`name`).
#[must_use]
pub fn server_display_name() -> String {
    local_hostname().unwrap_or_else(|| MDNS_FALLBACK_NAME.to_string())
}

fn local_hostname() -> Option<String> {
    let name = gethostname::gethostname().into_string().ok()?;
    let trimmed = name.trim().trim_end_matches(".local");
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::server_display_name;

    fn trimmed_gethostname() -> Option<String> {
        let raw = gethostname::gethostname();
        let host = raw.into_string().ok()?;
        let trimmed = host.trim().trim_end_matches(".local");
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        }
    }

    #[test]
    fn server_display_name_is_non_empty() {
        let name = server_display_name();
        assert!(!name.is_empty());
    }

    #[test]
    fn server_display_name_matches_gethostname_when_set() {
        match trimmed_gethostname() {
            Some(expected) => assert_eq!(server_display_name(), expected),
            None => assert_eq!(server_display_name(), "Plix"),
        }
    }
}
