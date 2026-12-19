use std::future::Future;
use std::io::BufReader;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicI64, Ordering};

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
        seen_at: i64,
    ) -> impl Future<Output = Result<(), CatalogError>> + Send;

    fn delete_memory_items_not_seen_since(
        &self,
        library_id: &str,
        seen_at: i64,
    ) -> impl Future<Output = Result<(), CatalogError>> + Send;
}

#[must_use]
pub fn stable_memory_item_id(library_id: &str, path: &str) -> String {
    format!("memory:{library_id}:{path}")
}

/// # Errors
///
/// Propagates filesystem walk failures and catalog errors as [`MemoriesScanError`].
pub async fn scan_memories_library<P: Probe + ?Sized, C: MemoryCatalog>(
    catalog: &C,
    library: &ScanLibrary,
    probe: &P,
    on_progress: Option<&(dyn Fn(u32, u32) + Send + Sync)>,
) -> Result<MemoriesScanSummary, MemoriesScanError> {
    let scan_started_at = scan_started_at_ms();
    let root = PathBuf::from(&library.path);
    let CollectedFiles { files, skipped } = collect_memory_files(&root)?;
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
            .upsert_memory_item(&item, scan_started_at)
            .await
            .map_err(|e| MemoriesScanError::Catalog(e.to_string()))?;
        summary.items_upserted += 1;
    }

    if skipped == 0 {
        catalog
            .delete_memory_items_not_seen_since(&library.id, scan_started_at)
            .await
            .map_err(|e| MemoriesScanError::Catalog(e.to_string()))?;
    } else {
        log::warn!(
            "memories scan: skipping prune for library {} after partial walk ({skipped} skipped paths)",
            library.id
        );
    }

    Ok(summary)
}

static NEXT_SCAN_STAMP: AtomicI64 = AtomicI64::new(0);

/// Millisecond stamp unique per scan so back-to-back rescans in the same ms still prune.
fn scan_started_at_ms() -> i64 {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX));
    loop {
        let prev = NEXT_SCAN_STAMP.load(Ordering::Relaxed);
        let stamp = if now > prev { now } else { prev + 1 };
        if NEXT_SCAN_STAMP
            .compare_exchange_weak(prev, stamp, Ordering::Relaxed, Ordering::Relaxed)
            .is_ok()
        {
            return stamp;
        }
    }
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
    let exif::Value::Ascii(values) = &field.value else {
        return None;
    };
    let raw = values.first()?;
    let dt = exif::DateTime::from_ascii(raw).ok()?;
    if !(1..=12).contains(&dt.month) || !(1..=31).contains(&dt.day) {
        return None;
    }
    Some(format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
        dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second
    ))
}

fn file_mtime_rfc3339(path: &Path) -> Option<String> {
    let modified = std::fs::metadata(path).ok()?.modified().ok()?;
    let datetime: time::OffsetDateTime = modified.into();
    datetime
        .format(&time::format_description::well_known::Rfc3339)
        .ok()
}

struct CollectedFiles {
    files: Vec<PathBuf>,
    skipped: u32,
}

fn collect_memory_files(root: &Path) -> Result<CollectedFiles, MemoriesScanError> {
    let mut files = Vec::new();
    let mut skipped = 0;
    collect_memory_files_rec(root, root, &mut files, &mut skipped)?;
    files.sort();
    Ok(CollectedFiles { files, skipped })
}

fn collect_memory_files_rec(
    root: &Path,
    dir: &Path,
    out: &mut Vec<PathBuf>,
    skipped: &mut u32,
) -> Result<(), MemoriesScanError> {
    let entries = match std::fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(source) => {
            if dir == root {
                return Err(MemoriesScanError::Io {
                    path: dir.display().to_string(),
                    source,
                });
            }
            log::warn!(
                "memories scan: skipping unreadable directory {}: {source}",
                dir.display()
            );
            *skipped = skipped.saturating_add(1);
            return Ok(());
        }
    };
    for entry in entries {
        let entry = match entry {
            Ok(entry) => entry,
            Err(source) => {
                if dir == root {
                    return Err(MemoriesScanError::Io {
                        path: dir.display().to_string(),
                        source,
                    });
                }
                log::warn!(
                    "memories scan: skipping unreadable directory {}: {source}",
                    dir.display()
                );
                *skipped = skipped.saturating_add(1);
                continue;
            }
        };
        let path = entry.path();
        let file_type = match entry.file_type() {
            Ok(file_type) => file_type,
            Err(source) => {
                log::warn!(
                    "memories scan: skipping file with unknown type {}: {source}",
                    path.display()
                );
                *skipped = skipped.saturating_add(1);
                continue;
            }
        };
        if file_type.is_dir() {
            collect_memory_files_rec(root, &path, out, skipped)?;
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
                "jpg" | "jpeg" | "png" | "webp"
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
