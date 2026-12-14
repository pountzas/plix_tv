use std::path::PathBuf;
use std::sync::Arc;

use media_core::{
    scan_memories_library, FakeProbe, LibraryKind, MemoryCatalog, MemoryItemUpsert,
    MemoryMediaKind, ProbeResult, ScanLibrary,
};
use tokio::sync::Mutex;

struct RecordingCatalog {
    items: Arc<Mutex<Vec<MemoryItemUpsert>>>,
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
    ) -> Result<(), media_core::CatalogError> {
        self.items.lock().await.push(item.clone());
        Ok(())
    }
}

fn fixture_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/memories")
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
        .find(|i| i.media_kind == MemoryMediaKind::Photo)
        .expect("photo");
    assert!(photo.width.is_some());
    assert!(photo.height.is_some());
    let video = items
        .iter()
        .find(|i| i.media_kind == MemoryMediaKind::Video)
        .expect("video");
    assert_eq!(video.duration_ms, Some(12_000));
    assert_eq!(video.width, Some(1920));
    assert_eq!(video.height, Some(1080));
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
