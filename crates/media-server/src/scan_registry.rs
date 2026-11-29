use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use time::OffsetDateTime;

#[derive(Clone, Debug)]
pub struct ActiveLibraryScan {
    pub files_seen: u32,
    pub files_total: u32,
    pub started_at: OffsetDateTime,
}

#[derive(Clone, Default)]
pub struct LibraryScanRegistry {
    active: Arc<Mutex<HashMap<String, ActiveLibraryScan>>>,
}

impl LibraryScanRegistry {
    pub fn try_begin(&self, library_id: &str) -> bool {
        let mut map = self.active.lock().expect("scan registry lock");
        if map.contains_key(library_id) {
            return false;
        }
        map.insert(
            library_id.to_string(),
            ActiveLibraryScan {
                files_seen: 0,
                files_total: 0,
                started_at: OffsetDateTime::now_utc(),
            },
        );
        true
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

    pub fn get_active(&self, library_id: &str) -> Option<ActiveLibraryScan> {
        self.active.lock().ok()?.get(library_id).cloned()
    }
}
