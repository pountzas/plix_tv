use sha2::{Digest, Sha256};

/// Stable primary key for a Greek free TV catalog row (per official page URL).
#[must_use]
pub fn stable_greek_free_tv_title_id(
    library_id: &str,
    channel_id: &str,
    official_page_url: &str,
) -> String {
    let mut hasher = Sha256::new();
    hasher.update(library_id.as_bytes());
    hasher.update([0]);
    hasher.update(channel_id.as_bytes());
    hasher.update([0]);
    hasher.update(official_page_url.as_bytes());
    let digest = hasher.finalize();
    let mut hex = String::with_capacity(digest.len() * 2);
    for byte in digest {
        use std::fmt::Write;
        let _ = write!(hex, "{byte:02x}");
    }
    format!("gftv:{hex}")
}
