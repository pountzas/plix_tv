#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LibraryKind {
    Movies,
    Tv,
    Music,
    Memories,
    GreekFreeTv,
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

#[must_use]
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

#[must_use]
pub fn file_stem(file_name: &str) -> &str {
    match file_name.rsplit_once('.') {
        Some((stem, _)) => stem,
        None => file_name,
    }
}

fn parse_paren_year_movie(stem: &str) -> Option<ParsedMovie> {
    let stem = stem.trim();
    let mut search_end = stem.len();
    while let Some(open) = stem[..search_end].rfind(" (") {
        let after_open = &stem[open + 2..search_end];
        let Some(close) = after_open.find(')') else {
            search_end = open;
            if search_end == 0 {
                break;
            }
            continue;
        };
        let year_str = after_open[..close].trim();
        let year = year_str
            .parse::<u16>()
            .ok()
            .filter(|y| (1900..=2100).contains(y));
        if let Some(year) = year {
            let title = stem[..open].trim();
            if !title.is_empty() {
                return Some(ParsedMovie {
                    title: title.to_string(),
                    year: Some(year),
                });
            }
        }
        search_end = open;
        if search_end == 0 {
            break;
        }
    }
    None
}

fn parse_dot_style_movie(stem: &str) -> Option<ParsedMovie> {
    if !stem.contains('.') {
        return None;
    }
    let stem = strip_bracket_tags(stem);
    let parts: Vec<&str> = stem.split('.').filter(|p| !p.is_empty()).collect();
    if parts.len() < 2 {
        return None;
    }
    let year_idx = parts
        .iter()
        .enumerate()
        .skip(1)
        .filter(|(_, part)| parse_year_token(part).is_some())
        .map(|(idx, _)| idx)
        .next_back()?;
    let year = parse_year_token(parts[year_idx])?;
    let title = parts[..year_idx]
        .iter()
        .map(|part| part.replace('_', " "))
        .collect::<Vec<_>>()
        .join(" ");
    if title.trim().is_empty() {
        return None;
    }
    Some(ParsedMovie {
        title,
        year: Some(year),
    })
}

fn strip_bracket_tags(stem: &str) -> String {
    let mut out = String::with_capacity(stem.len());
    let mut in_brackets = false;
    for ch in stem.chars() {
        match ch {
            '[' => in_brackets = true,
            ']' if in_brackets => in_brackets = false,
            _ if !in_brackets => out.push(ch),
            _ => {}
        }
    }
    out.trim().to_string()
}

fn parse_year_token(part: &str) -> Option<u16> {
    if part.len() != 4 || !part.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    part.parse::<u16>()
        .ok()
        .filter(|y| (1900..=2100).contains(y))
}
