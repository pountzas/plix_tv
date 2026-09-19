#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LibraryKind {
    Movies,
    Tv,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedMovie {
    pub title: String,
    pub year: Option<u16>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedEpisode {
    pub show_title: String,
    pub season: u16,
    pub episode: u16,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ParsedMediaName {
    Movie(ParsedMovie),
    Episode(ParsedEpisode),
    Unrecognized,
}

pub fn parse_media_file_name(file_name: &str) -> ParsedMediaName {
    let stem = file_stem(file_name);
    if let Some(movie) = parse_paren_year_movie(stem) {
        return ParsedMediaName::Movie(movie);
    }
    if let Some(movie) = parse_dot_style_movie(stem) {
        return ParsedMediaName::Movie(movie);
    }
    ParsedMediaName::Unrecognized
}

fn file_stem(file_name: &str) -> &str {
    match file_name.rsplit_once('.') {
        Some((stem, _)) => stem,
        None => file_name,
    }
}

fn parse_paren_year_movie(stem: &str) -> Option<ParsedMovie> {
    let stem = stem.trim();
    let open = stem.rfind(" (")?;
    if !stem.ends_with(')') {
        return None;
    }
    let year_str = &stem[open + 2..stem.len() - 1];
    let year = year_str
        .parse::<u16>()
        .ok()
        .filter(|y| (1900..=2100).contains(y))?;
    let title = stem[..open].trim();
    if title.is_empty() {
        return None;
    }
    Some(ParsedMovie {
        title: title.to_string(),
        year: Some(year),
    })
}

fn parse_dot_style_movie(stem: &str) -> Option<ParsedMovie> {
    let parts: Vec<&str> = stem.split('.').filter(|p| !p.is_empty()).collect();
    if parts.len() < 2 {
        return None;
    }
    let year = parts.last()?.parse::<u16>().ok().filter(|y| (1900..=2100).contains(y))?;
    let title = parts[..parts.len() - 1].join(" ");
    Some(ParsedMovie {
        title,
        year: Some(year),
    })
}
