#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::SystemTime;

use exif::experimental::Writer;
use exif::{Field, In, Tag, Value};

use media_core::{
    scan_memories_library, FakeProbe, LibraryKind, MemoryCatalog, MemoryItemUpsert,
    MemoryMediaKind, ProbeResult, ScanLibrary,
};
use tokio::sync::Mutex;

#[derive(Clone)]
struct StoredMemoryItem {
    item: MemoryItemUpsert,
    seen_at: i64,
}

struct RecordingCatalog {
    items: Arc<Mutex<Vec<StoredMemoryItem>>>,
}

impl RecordingCatalog {
    fn new() -> Self {
        Self {
            items: Arc::new(Mutex::new(Vec::new())),
        }
    }
}

impl MemoryCatalog for RecordingCatalog {
    async fn upsert_memory_item(
        &self,
        item: &MemoryItemUpsert,
        seen_at: i64,
    ) -> Result<(), media_core::CatalogError> {
        let mut items = self.items.lock().await;
        if let Some(stored) = items.iter_mut().find(|s| s.item.id == item.id) {
            stored.item = item.clone();
            stored.seen_at = seen_at;
        } else {
            items.push(StoredMemoryItem {
                item: item.clone(),
                seen_at,
            });
        }
        Ok(())
    }

    async fn delete_memory_items_not_seen_since(
        &self,
        library_id: &str,
        seen_at: i64,
    ) -> Result<(), media_core::CatalogError> {
        self.items
            .lock()
            .await
            .retain(|s| s.item.library_id != library_id || s.seen_at >= seen_at);
        Ok(())
    }
}

fn fixture_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/memories")
}

fn write_jpeg_with_datetime_original(dest: &Path, base_jpeg: &Path, datetime_original: &str) {
    let exif_ver = Field {
        tag: Tag::ExifVersion,
        ifd_num: In::PRIMARY,
        value: Value::Undefined(b"0231".to_vec(), 0),
    };
    let taken = Field {
        tag: Tag::DateTimeOriginal,
        ifd_num: In::PRIMARY,
        value: Value::Ascii(vec![datetime_original.as_bytes().to_vec()]),
    };
    let mut writer = Writer::new();
    writer.push_field(&exif_ver);
    writer.push_field(&taken);
    let mut tiff = Cursor::new(Vec::new());
    writer.write(&mut tiff, true).expect("write exif");
    let mut app1_payload = b"Exif\0\0".to_vec();
    app1_payload.extend_from_slice(&tiff.into_inner());
    let seg_len = app1_payload.len() + 2;
    let base = std::fs::read(base_jpeg).expect("read base jpeg");
    assert!(base.starts_with(&[0xff, 0xd8]), "jpeg SOI");
    let mut out = vec![0xff, 0xd8];
    out.extend_from_slice(&[0xff, 0xe1]);
    out.extend_from_slice(&u16::try_from(seg_len).expect("segment size").to_be_bytes());
    out.extend_from_slice(&app1_payload);
    out.extend_from_slice(&base[2..]);
    std::fs::write(dest, out).expect("write jpeg");
}

fn rfc3339_mtime(path: &Path) -> String {
    let modified = std::fs::metadata(path)
        .expect("metadata")
        .modified()
        .expect("mtime");
    let datetime: time::OffsetDateTime = modified.into();
    datetime
        .format(&time::format_description::well_known::Rfc3339)
        .expect("format mtime")
}

#[tokio::test]
async fn scan_memories_indexes_photo_and_video_without_movie_parser() {
    let dir = tempfile::tempdir().expect("tempdir");
    std::fs::copy(
        fixture_root().join("holiday.jpg"),
        dir.path().join("holiday.jpg"),
    )
    .expect("copy jpg");
    std::fs::copy(fixture_root().join("clip.mp4"), dir.path().join("clip.mp4")).expect("copy mp4");
    std::fs::write(dir.path().join("notes.txt"), b"skip me").expect("txt");

    let library = ScanLibrary {
        id: "lib-mem".to_string(),
        kind: LibraryKind::Memories,
        path: dir.path().display().to_string(),
    };
    let catalog = RecordingCatalog::new();
    let probe = FakeProbe::new(ProbeResult {
        container: "mp4".to_string(),
        duration_ms: Some(12_000),
        video: vec![media_core::VideoStream {
            index: 0,
            codec: "h264".to_string(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![],
        subtitles: vec![],
    });

    let summary = scan_memories_library(&catalog, &library, &probe, None)
        .await
        .expect("scan");
    assert_eq!(summary.files_seen, 2);
    assert_eq!(summary.items_upserted, 2);

    let items = catalog.items.lock().await;
    assert_eq!(items.len(), 2);
    let photo = items
        .iter()
        .find(|i| i.item.media_kind == MemoryMediaKind::Photo)
        .expect("photo");
    assert!(photo.item.width.is_some());
    assert!(photo.item.height.is_some());
    let video = items
        .iter()
        .find(|i| i.item.media_kind == MemoryMediaKind::Video)
        .expect("video");
    assert_eq!(video.item.duration_ms, Some(12_000));
    assert_eq!(video.item.width, Some(1920));
    assert_eq!(video.item.height, Some(1080));
}

#[tokio::test]
async fn scan_memories_is_idempotent_on_rescan() {
    let dir = tempfile::tempdir().expect("tempdir");
    std::fs::copy(
        fixture_root().join("holiday.jpg"),
        dir.path().join("holiday.jpg"),
    )
    .expect("copy jpg");

    let library = ScanLibrary {
        id: "lib-mem".to_string(),
        kind: LibraryKind::Memories,
        path: dir.path().display().to_string(),
    };
    let catalog = RecordingCatalog::new();
    let probe = FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    });

    scan_memories_library(&catalog, &library, &probe, None)
        .await
        .expect("first");
    let second = scan_memories_library(&catalog, &library, &probe, None)
        .await
        .expect("second");
    assert_eq!(second.files_seen, 1);
    assert_eq!(second.items_upserted, 1);
}

#[tokio::test]
async fn scan_memories_photo_taken_at_comes_from_exif() {
    let dir = tempfile::tempdir().expect("tempdir");
    let exif_photo = dir.path().join("dated.jpg");
    write_jpeg_with_datetime_original(
        &exif_photo,
        &fixture_root().join("holiday.jpg"),
        "2019:07:04 18:30:00",
    );
    let no_exif_photo = dir.path().join("holiday.jpg");
    std::fs::copy(fixture_root().join("holiday.jpg"), &no_exif_photo).expect("copy jpg");
    let fixed_mtime = SystemTime::UNIX_EPOCH + std::time::Duration::from_mins(26_127_740); // 2019-09-05T10:00:00Z
    std::fs::OpenOptions::new()
        .write(true)
        .open(&no_exif_photo)
        .expect("open for mtime")
        .set_modified(fixed_mtime)
        .expect("set mtime");
    let expected_mtime = rfc3339_mtime(&no_exif_photo);

    let library = ScanLibrary {
        id: "lib-mem".to_string(),
        kind: LibraryKind::Memories,
        path: dir.path().display().to_string(),
    };
    let catalog = RecordingCatalog::new();
    let probe = FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    });

    scan_memories_library(&catalog, &library, &probe, None)
        .await
        .expect("scan");

    let items = catalog.items.lock().await;
    assert_eq!(items.len(), 2);
    let dated = items
        .iter()
        .find(|i| i.item.path.ends_with("dated.jpg"))
        .expect("dated photo");
    assert_eq!(dated.item.taken_at.as_deref(), Some("2019-07-04T18:30:00Z"));
    let plain = items
        .iter()
        .find(|i| i.item.path.ends_with("holiday.jpg"))
        .expect("plain photo");
    assert_eq!(
        plain.item.taken_at.as_deref(),
        Some(expected_mtime.as_str())
    );
}

#[tokio::test]
async fn scan_memories_ignores_heic_and_heif_files() {
    let dir = tempfile::tempdir().expect("tempdir");
    std::fs::write(dir.path().join("photo.heic"), b"not-heic").expect("heic");
    std::fs::write(dir.path().join("photo.heif"), b"not-heif").expect("heif");
    std::fs::copy(
        fixture_root().join("holiday.jpg"),
        dir.path().join("holiday.jpg"),
    )
    .expect("copy jpg");

    let library = ScanLibrary {
        id: "lib-mem".to_string(),
        kind: LibraryKind::Memories,
        path: dir.path().display().to_string(),
    };
    let catalog = RecordingCatalog::new();
    let probe = FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    });

    let summary = scan_memories_library(&catalog, &library, &probe, None)
        .await
        .expect("scan");
    assert_eq!(summary.files_seen, 1);
    assert_eq!(summary.items_upserted, 1);

    let items = catalog.items.lock().await;
    assert_eq!(items.len(), 1);
    assert!(items[0].item.path.ends_with("holiday.jpg"));
}

#[cfg(unix)]
#[tokio::test]
async fn scan_memories_does_not_prune_after_partial_walk() {
    use std::os::unix::fs::PermissionsExt;

    let dir = tempfile::tempdir().expect("tempdir");
    let hidden = dir.path().join("private");
    std::fs::create_dir(&hidden).expect("mkdir private");
    let inner_path = hidden.join("inner.jpg");
    std::fs::copy(fixture_root().join("holiday.jpg"), &inner_path).expect("copy inner");

    let library = ScanLibrary {
        id: "lib-mem".to_string(),
        kind: LibraryKind::Memories,
        path: dir.path().display().to_string(),
    };
    let catalog = RecordingCatalog::new();
    let probe = FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    });

    scan_memories_library(&catalog, &library, &probe, None)
        .await
        .expect("first scan");
    {
        let items = catalog.items.lock().await;
        assert_eq!(items.len(), 1);
        assert!(items[0].item.path.ends_with("inner.jpg"));
    }

    let mut perms = std::fs::metadata(&hidden)
        .expect("hidden metadata")
        .permissions();
    perms.set_mode(0o000);
    std::fs::set_permissions(&hidden, perms).expect("chmod private");

    scan_memories_library(&catalog, &library, &probe, None)
        .await
        .expect("partial rescan");

    let mut restore = std::fs::metadata(&hidden)
        .expect("hidden metadata")
        .permissions();
    restore.set_mode(0o700);
    std::fs::set_permissions(&hidden, restore).expect("restore private");

    let items = catalog.items.lock().await;
    assert_eq!(items.len(), 1);
    assert!(
        items[0].item.path.ends_with("inner.jpg"),
        "partial walk must not prune rows under skipped directories"
    );
}

#[cfg(unix)]
#[tokio::test]
async fn scan_memories_skips_unreadable_subdirectory() {
    use std::os::unix::fs::PermissionsExt;

    let dir = tempfile::tempdir().expect("tempdir");
    std::fs::copy(
        fixture_root().join("holiday.jpg"),
        dir.path().join("top.jpg"),
    )
    .expect("copy top");
    let hidden = dir.path().join("private");
    std::fs::create_dir(&hidden).expect("mkdir private");
    std::fs::copy(fixture_root().join("holiday.jpg"), hidden.join("inner.jpg"))
        .expect("copy inner");
    let mut perms = std::fs::metadata(&hidden)
        .expect("hidden metadata")
        .permissions();
    perms.set_mode(0o000);
    std::fs::set_permissions(&hidden, perms).expect("chmod private");

    let library = ScanLibrary {
        id: "lib-mem".to_string(),
        kind: LibraryKind::Memories,
        path: dir.path().display().to_string(),
    };
    let catalog = RecordingCatalog::new();
    let probe = FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    });

    let summary = scan_memories_library(&catalog, &library, &probe, None)
        .await
        .expect("scan should not fail on unreadable subdirectory");
    assert_eq!(summary.files_seen, 1);
    assert_eq!(summary.items_upserted, 1);

    let items = catalog.items.lock().await;
    assert_eq!(items.len(), 1);
    assert!(items[0].item.path.ends_with("top.jpg"));

    let mut restore = std::fs::metadata(&hidden)
        .expect("hidden metadata")
        .permissions();
    restore.set_mode(0o700);
    let _ = std::fs::set_permissions(&hidden, restore);
}

#[tokio::test]
async fn scan_memories_prunes_deleted_file_on_rescan() {
    let dir = tempfile::tempdir().expect("tempdir");
    let photo_path = dir.path().join("holiday.jpg");
    std::fs::copy(fixture_root().join("holiday.jpg"), &photo_path).expect("copy jpg");

    let library = ScanLibrary {
        id: "lib-mem".to_string(),
        kind: LibraryKind::Memories,
        path: dir.path().display().to_string(),
    };
    let catalog = RecordingCatalog::new();
    let probe = FakeProbe::new(ProbeResult {
        container: String::new(),
        duration_ms: None,
        video: vec![],
        audio: vec![],
        subtitles: vec![],
    });

    scan_memories_library(&catalog, &library, &probe, None)
        .await
        .expect("first scan");
    std::fs::remove_file(&photo_path).expect("delete photo");

    scan_memories_library(&catalog, &library, &probe, None)
        .await
        .expect("rescan");

    let items = catalog.items.lock().await;
    assert!(
        items.is_empty(),
        "deleted file should be pruned from the catalog after rescan"
    );
}
