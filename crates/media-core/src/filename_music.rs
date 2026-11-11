#[derive(Debug, PartialEq, Eq)]
pub struct ParsedTrack {
    pub artist: String,
    pub album: String,
    pub title: String,
    pub track_number: Option<u16>,
}

/// `NN - Artist - Title.ext`. Album is not part of this convention.
pub fn parse_music_file_name(file_name: &str) -> Option<ParsedTrack> {
    let stem = file_name
        .rsplit_once('.')
        .map(|(stem, _ext)| stem)
        .unwrap_or(file_name);
    let mut parts = stem.splitn(3, " - ").map(str::trim);
    let track_number = parts.next()?.parse::<u16>().ok()?;
    let artist = parts.next()?;
    let title = parts.next()?;
    if artist.is_empty() || title.is_empty() {
        return None;
    }
    Some(ParsedTrack {
        artist: artist.to_string(),
        album: String::new(),
        title: title.to_string(),
        track_number: Some(track_number),
    })
}
