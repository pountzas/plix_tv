use std::future::Future;
use std::io::BufReader;
use std::path::{Path, PathBuf};

use thiserror::Error;

use crate::probe::{Probe, ProbeResult};
use crate::scan::{CatalogError, ScanLibrary};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MemoryMediaKind {
    Photo,
    Video,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MemoryItemUpsert {
    pub id: String,
    pub library_id: String,
    pub path: String,
    pub media_kind: MemoryMediaKind,
    pub taken_at: Option<String>,
    pub width: Option<i32>,
    pub height: Option<i32>,
    pub duration_ms: Option<i64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MemoriesScanSummary {
    pub files_seen: u32,
    pub items_upserted: u32,
}

#[derive(Debug, Error)]
pub enum MemoriesScanError {
    #[error("io error at {path}: {source}")]
    Io {
        path: String,
        #[source]
        source: std::io::Error,
    },
    #[error("catalog error: {0}")]
    Catalog(String),
}

pub trait MemoryCatalog: Send + Sync {
    fn upsert_memory_item(
        &self,
        item: &MemoryItemUpsert,
    ) -> impl Future<Output = Result<(), CatalogError>> + Send;
}

pub fn stable_memory_item_id(library_id: &str, path: &str) -> String {
    format!("memory:{library_id}:{path}")
}

pub async fn scan_memories_library<P: Probe + ?Sized, C: MemoryCatalog>(
    catalog: &C,
    library: &ScanLibrary,
    probe: &P,
    on_progress: Option<&(dyn Fn(u32, u32) + Send + Sync)>,
) -> Result<MemoriesScanSummary, MemoriesScanError> {
    let root = PathBuf::from(&library.path);
    let files = collect_memory_files(&root)?;
    let files_total = u32::try_from(files.len()).unwrap_or(u32::MAX);
    let mut summary = MemoriesScanSummary {
        files_seen: 0,
        items_upserted: 0,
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
        let Some(item) = inspect_memory_file(&library.id, Path::new(&path_str), probe) else {
            continue;
        };
        catalog
            .upsert_memory_item(&item)
            .await
            .map_err(|e| MemoriesScanError::Catalog(e.to_string()))?;
        summary.items_upserted += 1;
    }

    Ok(summary)
}

fn inspect_memory_file<P: Probe + ?Sized>(
    library_id: &str,
    path: &Path,
    probe: &P,
) -> Option<MemoryItemUpsert> {
    let path_str = path.display().to_string();
    if is_photo_extension(path) {
        let (width, height, taken_at) = photo_metadata(path);
        return Some(MemoryItemUpsert {
            id: stable_memory_item_id(library_id, &path_str),
            library_id: library_id.to_string(),
            path: path_str,
            media_kind: MemoryMediaKind::Photo,
            taken_at,
            width,
            height,
            duration_ms: None,
        });
    }
    if is_video_extension(path) {
        let probe_result = probe.probe(path).ok();
        let (width, height, duration_ms) = video_metadata(probe_result.as_ref());
        return Some(MemoryItemUpsert {
            id: stable_memory_item_id(library_id, &path_str),
            library_id: library_id.to_string(),
            path: path_str,
            media_kind: MemoryMediaKind::Video,
            taken_at: file_mtime_rfc3339(path),
            width,
            height,
            duration_ms,
        });
    }
    None
}

fn video_metadata(probe: Option<&ProbeResult>) -> (Option<i32>, Option<i32>, Option<i64>) {
    let Some(probe) = probe else {
        return (None, None, None);
    };
    let video = probe.video.first();
    let width = video
        .and_then(|v| v.width)
        .map(|w| i32::try_from(w).unwrap_or(0));
    let height = video
        .and_then(|v| v.height)
        .map(|h| i32::try_from(h).unwrap_or(0));
    let duration_ms = probe.duration_ms.and_then(|ms| i64::try_from(ms).ok());
    (width, height, duration_ms)
}

fn photo_metadata(path: &Path) -> (Option<i32>, Option<i32>, Option<String>) {
    let dimensions = imagesize::size(path).ok();
    let width = dimensions.map(|d| i32::try_from(d.width).unwrap_or(0));
    let height = dimensions.map(|d| i32::try_from(d.height).unwrap_or(0));
    let taken_at = exif_taken_at(path).or_else(|| file_mtime_rfc3339(path));
    (width, height, taken_at)
}

fn exif_taken_at(path: &Path) -> Option<String> {
    let file = std::fs::File::open(path).ok()?;
    let mut bufreader = BufReader::new(file);
    let exif = exif::Reader::new()
        .read_from_container(&mut bufreader)
        .ok()?;
    let field = exif
        .get_field(exif::Tag::DateTimeOriginal, exif::In::PRIMARY)
        .or_else(|| exif.get_field(exif::Tag::DateTime, exif::In::PRIMARY))?;
    let raw = field.display_value().to_string();
    parse_exif_datetime(&raw)
}

fn parse_exif_datetime(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    let mut parts = trimmed.split(' ');
    let date = parts.next()?;
    let time = parts.next().unwrap_or("00:00:00");
    let mut date_parts = date.split(':');
    let year = date_parts.next()?;
    let month = date_parts.next()?;
    let day = date_parts.next()?;
    Some(format!("{year}-{month}-{day}T{time}Z"))
}

fn file_mtime_rfc3339(path: &Path) -> Option<String> {
    let modified = std::fs::metadata(path).ok()?.modified().ok()?;
    let datetime: time::OffsetDateTime = modified.into();
    datetime
        .format(&time::format_description::well_known::Rfc3339)
        .ok()
}

fn collect_memory_files(root: &Path) -> Result<Vec<PathBuf>, MemoriesScanError> {
    let mut out = Vec::new();
    collect_memory_files_rec(root, &mut out)?;
    out.sort();
    Ok(out)
}

fn collect_memory_files_rec(dir: &Path, out: &mut Vec<PathBuf>) -> Result<(), MemoriesScanError> {
    let entries = std::fs::read_dir(dir).map_err(|source| MemoriesScanError::Io {
        path: dir.display().to_string(),
        source,
    })?;
    for entry in entries {
        let entry = entry.map_err(|source| MemoriesScanError::Io {
            path: dir.display().to_string(),
            source,
        })?;
        let path = entry.path();
        let file_type = entry.file_type().map_err(|source| MemoriesScanError::Io {
            path: path.display().to_string(),
            source,
        })?;
        if file_type.is_dir() {
            collect_memory_files_rec(&path, out)?;
        } else if file_type.is_file() && (is_photo_extension(&path) || is_video_extension(&path)) {
            out.push(path);
        }
    }
    Ok(())
}

fn is_photo_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|ext| {
            matches!(
                ext.to_ascii_lowercase().as_str(),
                "jpg" | "jpeg" | "png" | "webp" | "heic" | "heif"
            )
        })
}

fn is_video_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|ext| {
            matches!(
                ext.to_ascii_lowercase().as_str(),
                "mp4" | "mkv" | "avi" | "mov"
            )
        })
}
