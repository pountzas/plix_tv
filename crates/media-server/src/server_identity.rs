const MDNS_FALLBACK_NAME: &str = "Plix";

/// Display name shared by mDNS advertisement and `GET /api/server` (`name`).
pub fn server_display_name() -> String {
    local_hostname().unwrap_or_else(|| MDNS_FALLBACK_NAME.to_string())
}

fn local_hostname() -> Option<String> {
    for key in ["COMPUTERNAME", "HOSTNAME"] {
        if let Ok(name) = std::env::var(key) {
            let trimmed = name.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::server_display_name;

    #[test]
    fn server_display_name_is_non_empty() {
        let name = server_display_name();
        assert!(!name.is_empty());
    }
}