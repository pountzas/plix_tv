use std::future::Future;
use std::path::{Path, PathBuf};

use thiserror::Error;

use sha2::{Digest, Sha256};

use crate::edition::parse_edition_from_stem;
use crate::filename::{file_stem, parse_media_file_name, LibraryKind, ParsedMediaName};
use crate::probe::{Probe, ProbeError, ProbeResult};

/// Library target for a filesystem scan (id + kind + root path).
///
/// Intentionally independent of `media-db::LibraryRecord` so `media-core`
/// does not depend on `media-db` (avoids a crate cycle).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ScanLibrary {
    pub id: String,
    pub kind: LibraryKind,
    pub path: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CatalogMovie {
    pub id: String,
    pub library_id: String,
    pub title: String,
    pub year: Option<i32>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CatalogShow {
    pub id: String,
    pub library_id: String,
    pub title: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CatalogSeason {
    pub id: String,
    pub show_id: String,
    pub season_number: i32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CatalogEpisode {
    pub id: String,
    pub season_id: String,
    pub episode_number: i32,
    pub title: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CatalogMediaFile {
    pub id: String,
    pub library_id: String,
    pub path: String,
    pub movie_id: Option<String>,
    pub episode_id: Option<String>,
    pub edition: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ScanSummary {
    pub files_seen: u32,
    pub movies_upserted: u32,
    pub episodes_upserted: u32,
}

#[derive(Debug, Error)]
pub enum ScanError {
    #[error("io error at {path}: {source}")]
    Io {
        path: String,
        #[source]
        source: std::io::Error,
    },
    #[error("probe failed for {path}: {source}")]
    Probe {
        path: String,
        #[source]
        source: ProbeError,
    },
    #[error("catalog error: {0}")]
    Catalog(String),
}

#[derive(Debug, Error)]
pub enum CatalogError {
    #[error("{0}")]
    Message(String),
}

/// Persistence seam for scan upserts (implemented by adapters, e.g. media-db).
pub trait Catalog: Send + Sync {
    fn upsert_movie(
        &self,
        movie: &CatalogMovie,
    ) -> impl Future<Output = Result<(), CatalogError>> + Send;

    fn upsert_show_tree(
        &self,
        show: &CatalogShow,
        season: &CatalogSeason,
        episode: &CatalogEpisode,
    ) -> impl Future<Output = Result<(), CatalogError>> + Send;

    fn upsert_media_file(
        &self,
        file: &CatalogMediaFile,
    ) -> impl Future<Output = Result<(), CatalogError>> + Send;

    fn replace_media_probe(
        &self,
        media_file_id: &str,
        probe: &ProbeResult,
    ) -> impl Future<Output = Result<(), CatalogError>> + Send;
}

/// Walk `library.path` for video files, probe each, parse names, upsert via `catalog`.
///
/// Signature diverges from the plan's `(&SqlitePool, &LibraryRecord, &P)` to take
/// `&C: Catalog` + `ScanLibrary` and avoid a `media-core` → `media-db` dependency cycle.
///
/// # Errors
///
/// Propagates walk failures and catalog errors as [`ScanError`].
pub async fn scan_library<P: Probe, C: Catalog>(
    catalog: &C,
    library: &ScanLibrary,
    probe: &P,
) -> Result<ScanSummary, ScanError> {
    scan_library_with_progress(catalog, library, probe, None).await
}

/// # Errors
///
/// Propagates walk failures and catalog errors as [`ScanError`].
#[allow(clippy::too_many_lines)] // One pass over files coordinates probe, parse, and catalog upserts.
pub async fn scan_library_with_progress<P: Probe, C: Catalog>(
    catalog: &C,
    library: &ScanLibrary,
    probe: &P,
    on_progress: Option<&(dyn Fn(u32, u32) + Send + Sync)>,
) -> Result<ScanSummary, ScanError> {
    if matches!(
        library.kind,
        LibraryKind::Music | LibraryKind::Memories | LibraryKind::GreekFreeTv
    ) {
        return Ok(ScanSummary {
            files_seen: 0,
            movies_upserted: 0,
            episodes_upserted: 0,
        });
    }

    let root = PathBuf::from(&library.path);
    let files = collect_video_files(&root)?;
    let files_total = u32::try_from(files.len()).unwrap_or(u32::MAX);
    let mut summary = ScanSummary {
        files_seen: 0,
        movies_upserted: 0,
        episodes_upserted: 0,
    };

    if let Some(progress) = on_progress {
        progress(0, files_total);
    }

    for path in files {
        summary.files_seen += 1;
        if let Some(progress) = on_progress {
            progress(summary.files_seen, files_total);
        }
        let path_str = path.display().to_string();
        let probe_result = probe.probe(&path).ok();

        let Some(file_name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let parsed = parse_media_file_name(file_name);

        #[allow(clippy::unnested_or_patterns)]
        // Readable list of library/kind pairs that share the same no-op.
        if matches!(
            (library.kind, &parsed),
            (LibraryKind::Music, _)
                | (LibraryKind::Memories, _)
                | (LibraryKind::Movies, ParsedMediaName::Episode(_))
                | (LibraryKind::Movies, ParsedMediaName::Unrecognized)
                | (LibraryKind::Tv, ParsedMediaName::Movie(_))
                | (LibraryKind::Tv, ParsedMediaName::Unrecognized)
        ) {
            continue;
        }

        match (library.kind, parsed) {
            (LibraryKind::Movies, ParsedMediaName::Movie(movie)) => {
                let year = movie.year.map(i32::from);
                let record = CatalogMovie {
                    id: stable_movie_id(&library.id, &movie.title, year),
                    library_id: library.id.clone(),
                    title: movie.title,
                    year,
                };
                catalog
                    .upsert_movie(&record)
                    .await
                    .map_err(|e| ScanError::Catalog(e.to_string()))?;
                let edition = parse_edition_from_stem(file_stem(file_name));
                let media_file = CatalogMediaFile {
                    id: stable_media_file_id(&library.id, &path_str),
                    library_id: library.id.clone(),
                    path: path_str,
                    movie_id: Some(record.id.clone()),
                    episode_id: None,
                    edition,
                };
                catalog
                    .upsert_media_file(&media_file)
                    .await
                    .map_err(|e| ScanError::Catalog(e.to_string()))?;
                let stored_probe = probe_result.unwrap_or_else(empty_probe_result);
                catalog
                    .replace_media_probe(&media_file.id, &stored_probe)
                    .await
                    .map_err(|e| ScanError::Catalog(e.to_string()))?;
                summary.movies_upserted += 1;
            }
            (LibraryKind::Tv, ParsedMediaName::Episode(ep)) => {
                let show_id = stable_show_id(&library.id, &ep.show_title);
                let season_number = i32::from(ep.season);
                let episode_number = i32::from(ep.episode);
                let season_id = stable_season_id(&show_id, season_number);
                let episode_id = stable_episode_id(&season_id, episode_number);
                let show = CatalogShow {
                    id: show_id.clone(),
                    library_id: library.id.clone(),
                    title: ep.show_title,
                };
                let season = CatalogSeason {
                    id: season_id,
                    show_id,
                    season_number,
                };
                let episode = CatalogEpisode {
                    id: episode_id,
                    season_id: season.id.clone(),
                    episode_number,
                    title: None,
                };
                catalog
                    .upsert_show_tree(&show, &season, &episode)
                    .await
                    .map_err(|e| ScanError::Catalog(e.to_string()))?;
                let edition = parse_edition_from_stem(file_stem(file_name));
                let media_file = CatalogMediaFile {
                    id: stable_media_file_id(&library.id, &path_str),
                    library_id: library.id.clone(),
                    path: path_str,
                    movie_id: None,
                    episode_id: Some(episode.id.clone()),
                    edition,
                };
                catalog
                    .upsert_media_file(&media_file)
                    .await
                    .map_err(|e| ScanError::Catalog(e.to_string()))?;
                let stored_probe = probe_result.unwrap_or_else(empty_probe_result);
                catalog
                    .replace_media_probe(&media_file.id, &stored_probe)
                    .await
                    .map_err(|e| ScanError::Catalog(e.to_string()))?;
                summary.episodes_upserted += 1;
            }
            _ => {}
        }
    }

    Ok(summary)
}

fn empty_probe_result() -> ProbeResult {
    ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    }
}

fn collect_video_files(root: &Path) -> Result<Vec<PathBuf>, ScanError> {
    let mut out = Vec::new();
    collect_video_files_rec(root, &mut out)?;
    out.sort();
    Ok(out)
}

fn collect_video_files_rec(dir: &Path, out: &mut Vec<PathBuf>) -> Result<(), ScanError> {
    let entries = std::fs::read_dir(dir).map_err(|source| ScanError::Io {
        path: dir.display().to_string(),
        source,
    })?;
    for entry in entries {
        let entry = entry.map_err(|source| ScanError::Io {
            path: dir.display().to_string(),
            source,
        })?;
        let path = entry.path();
        let file_type = entry.file_type().map_err(|source| ScanError::Io {
            path: path.display().to_string(),
            source,
        })?;
        if file_type.is_dir() {
            collect_video_files_rec(&path, out)?;
        } else if file_type.is_file() && is_video_extension(&path) {
            out.push(path);
        }
    }
    Ok(())
}

fn is_video_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|ext| matches!(ext.to_ascii_lowercase().as_str(), "mkv" | "mp4" | "avi"))
}

/// Stable primary key for a row in `media_files` (library + absolute path).
#[must_use]
pub fn stable_media_file_id(library_id: &str, path: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(library_id.as_bytes());
    hasher.update([0]);
    hasher.update(path.as_bytes());
    let digest = hasher.finalize();
    let mut hex = String::with_capacity(digest.len() * 2);
    for byte in digest {
        use std::fmt::Write;
        let _ = write!(hex, "{byte:02x}");
    }
    format!("file:{hex}")
}

#[must_use]
pub fn stable_movie_id(library_id: &str, title: &str, year: Option<i32>) -> String {
    match year {
        Some(y) => format!("movie:{library_id}:{title}:{y}"),
        None => format!("movie:{library_id}:{title}"),
    }
}

#[must_use]
pub fn stable_show_id(library_id: &str, title: &str) -> String {
    format!("show:{library_id}:{title}")
}

#[must_use]
pub fn stable_season_id(show_id: &str, season: i32) -> String {
    format!("season:{show_id}:{season}")
}

#[must_use]
pub fn stable_episode_id(season_id: &str, episode: i32) -> String {
    format!("episode:{season_id}:{episode}")
}
