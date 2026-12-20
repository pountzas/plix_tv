//! Edition tokens parsed from release filenames (Director's Cut, Remux, …).

const EDITION_TOKENS: &[(&str, &str)] = &[
    ("director's cut", "Director's Cut"),
    ("directors cut", "Director's Cut"),
    ("extended cut", "Extended Cut"),
    ("extended", "Extended"),
    ("theatrical", "Theatrical"),
    ("remux", "Remux"),
];

/// Normalize punctuation to spaces and lowercase for token search.
fn normalize_for_edition(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for ch in text.chars() {
        if ch == '\'' || ch == '\u{2019}' {
            continue;
        }
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
        } else {
            out.push(' ');
        }
    }
    while out.contains("  ") {
        out = out.replace("  ", " ");
    }
    out
}

/// Returns a display edition when a known token appears in the filename stem.
#[must_use]
pub fn parse_edition_from_stem(stem: &str) -> Option<String> {
    let normalized = normalize_for_edition(stem);
    let padded = format!(" {normalized} ");
    for (needle, label) in EDITION_TOKENS {
        if padded.contains(&format!(" {needle} ")) {
            return Some((*label).to_string());
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_directors_cut() {
        assert_eq!(
            parse_edition_from_stem("Heat.1995.DIRECTORS.CUT.1080p"),
            Some("Director's Cut".to_string())
        );
    }

    #[test]
    fn parse_remux() {
        assert_eq!(
            parse_edition_from_stem("Dune.Part.Two.2024.2160p.Remux"),
            Some("Remux".to_string())
        );
    }

    #[test]
    fn no_edition() {
        assert_eq!(parse_edition_from_stem("Heat (1995)"), None);
    }

    #[test]
    fn parse_apostrophe_directors_cut() {
        assert_eq!(
            parse_edition_from_stem("Dune.Director's.Cut.2021"),
            Some("Director's Cut".to_string())
        );
    }

    #[test]
    fn parse_extended_cut_before_extended() {
        assert_eq!(
            parse_edition_from_stem("Avatar.Extended.Cut.2009"),
            Some("Extended Cut".to_string())
        );
    }
}
