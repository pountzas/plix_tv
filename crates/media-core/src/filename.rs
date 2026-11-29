#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LibraryKind {
    Movies,
    Tv,
    Music,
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
    if let Some(episode) = parse_sxxexx_episode(stem) {
        return ParsedMediaName::Episode(episode);
    }
    if let Some(movie) = parse_paren_year_movie(stem) {
        return ParsedMediaName::Movie(movie);
    }
    if let Some(movie) = parse_dot_style_movie(stem) {
        return ParsedMediaName::Movie(movie);
    }
    ParsedMediaName::Unrecognized
}

fn parse_sxxexx_episode(stem: &str) -> Option<ParsedEpisode> {
    let bytes = stem.as_bytes();
    let len = stem.len();
    for start in 0..len {
        if !bytes[start].eq_ignore_ascii_case(&b's') {
            continue;
        }
        let mut idx = start + 1;
        let season_start = idx;
        while idx < len && bytes[idx].is_ascii_digit() {
            idx += 1;
        }
        if idx == season_start || idx >= len || !bytes[idx].eq_ignore_ascii_case(&b'e') {
            continue;
        }
        idx += 1;
        let episode_start = idx;
        while idx < len && bytes[idx].is_ascii_digit() {
            idx += 1;
        }
        if idx == episode_start {
            continue;
        }
        let Ok(season) = stem[season_start..episode_start - 1].parse::<u16>() else {
            continue;
        };
        let Ok(episode) = stem[episode_start..idx].parse::<u16>() else {
            continue;
        };
        let show_part = stem[..start].trim_end_matches(['.', ' ', '_']);
        let show_title = show_part
            .split('.')
            .filter(|p| !p.is_empty() && !segment_is_sxxexx_shaped(p))
            .collect::<Vec<_>>()
            .join(" ");
        if show_title.is_empty() {
            continue;
        }
        return Some(ParsedEpisode {
            show_title,
            season,
            episode,
        });
    }
    None
}

fn segment_is_sxxexx_shaped(part: &str) -> bool {
    let bytes = part.as_bytes();
    let len = part.len();
    if len < 4 || !bytes[0].eq_ignore_ascii_case(&b's') {
        return false;
    }
    let mut idx = 1;
    while idx < len && bytes[idx].is_ascii_digit() {
        idx += 1;
    }
    if idx == 1 || idx >= len || !bytes[idx].eq_ignore_ascii_case(&b'e') {
        return false;
    }
    idx += 1;
    let episode_start = idx;
    while idx < len && bytes[idx].is_ascii_digit() {
        idx += 1;
    }
    idx == len && idx > episode_start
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
    let year = parts
        .last()?
        .parse::<u16>()
        .ok()
        .filter(|y| (1900..=2100).contains(y))?;
    let title = parts[..parts.len() - 1].join(" ");
    Some(ParsedMovie {
        title,
        year: Some(year),
    })
}
