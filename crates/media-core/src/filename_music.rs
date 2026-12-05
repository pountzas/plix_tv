#[derive(Debug, PartialEq, Eq)]
pub struct ParsedTrack {
    pub artist: String,
    pub album: String,
    pub title: String,
    pub track_number: Option<u16>,
}

/// Music filename conventions, split on ` - `:
/// - `NN - Artist - Title.ext` — leading track number. Further segments stay in the title.
///   Album is empty here; the scanner fills it from the parent folder when the file is nested.
/// - `Artist - Title.ext` — no track number and no album in the name.
/// - `Artist - Album - Title.ext` — no track number. Further segments stay in the title.
pub fn parse_music_file_name(file_name: &str) -> Option<ParsedTrack> {
    let stem = file_name
        .rsplit_once('.')
        .map(|(stem, _ext)| stem)
        .unwrap_or(file_name);
    let parts: Vec<&str> = stem.split(" - ").map(str::trim).collect();
    if parts.len() < 2 {
        return None;
    }

    if let Ok(track_number) = parts[0].parse::<u16>() {
        if parts.len() < 3 || parts[1].is_empty() {
            return None;
        }
        let title = parts[2..].join(" - ");
        if title.is_empty() {
            return None;
        }
        return Some(ParsedTrack {
            artist: parts[1].to_string(),
            album: String::new(),
            title,
            track_number: Some(track_number),
        });
    }

    if parts[0].is_empty() {
        return None;
    }
    if parts.len() == 2 {
        if parts[1].is_empty() {
            return None;
        }
        return Some(ParsedTrack {
            artist: parts[0].to_string(),
            album: String::new(),
            title: parts[1].to_string(),
            track_number: None,
        });
    }

    let title = parts[2..].join(" - ");
    if parts[1].is_empty() || title.is_empty() {
        return None;
    }
    Some(ParsedTrack {
        artist: parts[0].to_string(),
        album: parts[1].to_string(),
        title,
        track_number: None,
    })
}
