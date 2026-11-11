use std::collections::HashMap;
use std::sync::{Arc, Mutex};

#[derive(Clone, Default)]
pub struct PosterCache {
    inner: Arc<Mutex<HashMap<String, Vec<u8>>>>,
}

impl PosterCache {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn insert(&self, id: impl Into<String>, bytes: Vec<u8>) {
        self.inner
            .lock()
            .expect("poster cache")
            .insert(id.into(), bytes);
    }

    pub fn contains(&self, id: &str) -> bool {
        self.inner.lock().expect("poster cache").contains_key(id)
    }

    pub fn get(&self, id: &str) -> Option<Vec<u8>> {
        self.inner.lock().expect("poster cache").get(id).cloned()
    }
}
