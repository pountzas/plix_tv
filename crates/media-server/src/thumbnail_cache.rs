use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use sha2::{Digest, Sha256};
use tokio::sync::Semaphore;

type InMemoryThumbnails = Vec<(String, Vec<u8>)>;

fn thumbnail_gen_permits() -> Arc<Semaphore> {
    let permits = std::thread::available_parallelism()
        .map_or(2, |n| n.get())
        .min(4);
    Arc::new(Semaphore::new(permits))
}

fn thumbnail_ffmpeg_permits() -> Arc<Semaphore> {
    Arc::new(Semaphore::new(2))
}

#[derive(Clone)]
pub struct ThumbnailCache {
    dir: Option<PathBuf>,
    /// In-memory fallback when no disk dir (tests without persistence).
    memory: Arc<Mutex<InMemoryThumbnails>>,
    gen_permits: Arc<Semaphore>,
    ffmpeg_permits: Arc<Semaphore>,
}

impl Default for ThumbnailCache {
    fn default() -> Self {
        Self::new()
    }
}

impl ThumbnailCache {
    pub fn new() -> Self {
        Self {
            dir: None,
            memory: Arc::new(Mutex::new(Vec::new())),
            gen_permits: thumbnail_gen_permits(),
            ffmpeg_permits: thumbnail_ffmpeg_permits(),
        }
    }

    pub fn open(dir: impl Into<PathBuf>) -> Self {
        let dir = dir.into();
        let _ = std::fs::create_dir_all(&dir);
        Self {
            dir: Some(dir),
            memory: Arc::new(Mutex::new(Vec::new())),
            gen_permits: thumbnail_gen_permits(),
            ffmpeg_permits: thumbnail_ffmpeg_permits(),
        }
    }

    pub fn gen_permits(&self) -> &Semaphore {
        &self.gen_permits
    }

    pub fn ffmpeg_permits(&self) -> &Semaphore {
        &self.ffmpeg_permits
    }


    pub fn cache_path(&self, cache_key: &str) -> Option<PathBuf> {
        self.dir.as_ref().map(|dir| thumbnail_path(dir, cache_key))
    }

    pub fn contains(&self, cache_key: &str) -> bool {
        match &self.dir {
            Some(dir) => std::fs::metadata(thumbnail_path(dir, cache_key))
                .map(|meta| meta.is_file() && meta.len() > 0)
                .unwrap_or(false),
            None => self
                .memory
                .lock()
                .expect("thumbnail cache")
                .iter()
                .any(|(key, _)| key == cache_key),
        }
    }

    pub fn get(&self, cache_key: &str) -> Option<Vec<u8>> {
        match &self.dir {
            Some(dir) => std::fs::read(thumbnail_path(dir, cache_key))
                .ok()
                .filter(|bytes| !bytes.is_empty()),
            None => self
                .memory
                .lock()
                .expect("thumbnail cache")
                .iter()
                .find(|(key, _)| key == cache_key)
                .map(|(_, bytes)| bytes.clone()),
        }
    }

    pub fn insert(&self, cache_key: impl Into<String>, bytes: Vec<u8>) {
        let cache_key = cache_key.into();
        if let Some(dir) = &self.dir {
            let path = thumbnail_path(dir, &cache_key);
            let tmp = path.with_extension("jpg.tmp");
            if std::fs::write(&tmp, &bytes).is_ok() {
                let _ = std::fs::remove_file(&path);
                let _ = std::fs::rename(&tmp, &path);
            }
            return;
        }
        let mut guard = self.memory.lock().expect("thumbnail cache");
        if let Some(slot) = guard.iter_mut().find(|(key, _)| *key == cache_key) {
            slot.1 = bytes;
        } else {
            guard.push((cache_key, bytes));
        }
    }
}

pub fn thumbnail_cache_key(
    item_id: &str,
    size_px: u32,
    source_len: u64,
    source_mtime_secs: i64,
) -> String {
    format!("{item_id}:{size_px}:{source_len}:{source_mtime_secs}")
}

fn thumbnail_path(dir: &Path, cache_key: &str) -> PathBuf {
    let mut hasher = Sha256::new();
    hasher.update(cache_key.as_bytes());
    dir.join(format!("{}.jpg", hex::encode(hasher.finalize())))
}
