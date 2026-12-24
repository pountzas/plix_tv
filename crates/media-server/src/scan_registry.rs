use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use time::OffsetDateTime;

#[derive(Clone, Debug)]
pub struct ActiveLibraryScan {
    pub files_seen: u32,
    pub files_total: u32,
    pub started_at: OffsetDateTime,
}

#[derive(Clone, Debug)]
pub struct ScanErrorRecord {
    pub message: String,
    pub at: OffsetDateTime,
}

#[derive(Clone, Default)]
pub struct LibraryScanRegistry {
    active: Arc<Mutex<HashMap<String, ActiveLibraryScan>>>,
    last_errors: Arc<Mutex<HashMap<String, ScanErrorRecord>>>,
}

pub struct ScanGuard {
    registry: LibraryScanRegistry,
    id: String,
}

impl ScanGuard {
    pub fn id(&self) -> &str {
        &self.id
    }

    pub fn registry(&self) -> &LibraryScanRegistry {
        &self.registry
    }
}

impl Drop for ScanGuard {
    fn drop(&mut self) {
        self.registry.finish(&self.id);
    }
}

impl LibraryScanRegistry {
    #[must_use]
    pub fn try_begin(&self, library_id: &str) -> Option<ScanGuard> {
        let mut map = crate::sync::lock_mutex(&self.active);
        if map.contains_key(library_id) {
            return None;
        }
        if let Ok(mut errors) = self.last_errors.lock() {
            errors.remove(library_id);
        }
        map.insert(
            library_id.to_string(),
            ActiveLibraryScan {
                files_seen: 0,
                files_total: 0,
                started_at: OffsetDateTime::now_utc(),
            },
        );
        Some(ScanGuard {
            registry: self.clone(),
            id: library_id.to_string(),
        })
    }

    pub fn set_progress(&self, library_id: &str, seen: u32, total: u32) {
        let Ok(mut map) = self.active.lock() else {
            return;
        };
        if let Some(entry) = map.get_mut(library_id) {
            entry.files_seen = seen;
            entry.files_total = total;
        }
    }

    pub fn finish(&self, library_id: &str) {
        if let Ok(mut map) = self.active.lock() {
            map.remove(library_id);
        }
    }

    #[must_use]
    pub fn get_active(&self, library_id: &str) -> Option<ActiveLibraryScan> {
        self.active.lock().ok()?.get(library_id).cloned()
    }

    pub fn record_error(&self, library_id: &str, message: String) {
        if let Ok(mut errors) = self.last_errors.lock() {
            errors.insert(
                library_id.to_string(),
                ScanErrorRecord {
                    message,
                    at: OffsetDateTime::now_utc(),
                },
            );
        }
    }

    #[must_use]
    pub fn get_last_error(&self, library_id: &str) -> Option<ScanErrorRecord> {
        self.last_errors.lock().ok()?.get(library_id).cloned()
    }
}
