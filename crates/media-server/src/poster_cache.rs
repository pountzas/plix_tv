use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use sha2::{Digest, Sha256};

#[derive(Clone, Default)]
pub struct PosterCache {
    inner: Arc<Mutex<HashMap<String, Vec<u8>>>>,
    dir: Option<PathBuf>,
}

impl PosterCache {
    pub fn new() -> Self {
        Self::default()
    }

    /// Disk-backed cache. A later [`PosterCache::open`] on the same directory
    /// reads bytes written by this one.
    pub fn open(dir: impl Into<PathBuf>) -> Self {
        let dir = dir.into();
        let _ = std::fs::create_dir_all(&dir);
        Self {
            inner: Arc::new(Mutex::new(HashMap::new())),
            dir: Some(dir),
        }
    }

    pub fn insert(&self, id: impl Into<String>, bytes: Vec<u8>) {
        let id = id.into();
        if let Some(dir) = &self.dir {
            let path = poster_path(dir, &id);
            let tmp = path.with_extension("jpg.tmp");
            if std::fs::write(&tmp, &bytes).is_ok() {
                let _ = std::fs::remove_file(&path);
                let _ = std::fs::rename(&tmp, &path);
            }
            return;
        }
        self.inner.lock().expect("poster cache").insert(id, bytes);
    }

    pub fn contains(&self, id: &str) -> bool {
        match &self.dir {
            Some(dir) => std::fs::metadata(poster_path(dir, id))
                .map(|meta| meta.is_file() && meta.len() > 0)
                .unwrap_or(false),
            None => self.inner.lock().expect("poster cache").contains_key(id),
        }
    }

    pub fn get(&self, id: &str) -> Option<Vec<u8>> {
        match &self.dir {
            Some(dir) => std::fs::read(poster_path(dir, id))
                .ok()
                .filter(|bytes| !bytes.is_empty()),
            None => self.inner.lock().expect("poster cache").get(id).cloned(),
        }
    }
}

fn poster_path(dir: &Path, id: &str) -> PathBuf {
    let mut hasher = Sha256::new();
    hasher.update(id.as_bytes());
    dir.join(format!("{}.jpg", hex::encode(hasher.finalize())))
}

#[cfg(test)]
mod tests {
    use super::PosterCache;

    #[test]
    fn poster_bytes_survive_a_new_cache_on_the_same_directory() {
        let dir = tempfile::tempdir().expect("tempdir");
        let cache = PosterCache::open(dir.path());
        cache.insert("movie:lib:Heat:1995", b"\xff\xd8fake".to_vec());
        drop(cache);

        let rebuilt = PosterCache::open(dir.path());
        assert_eq!(
            rebuilt.get("movie:lib:Heat:1995").as_deref(),
            Some(&b"\xff\xd8fake"[..])
        );
        assert!(rebuilt.contains("movie:lib:Heat:1995"));
        assert!(!rebuilt.contains("missing"));
    }
}
