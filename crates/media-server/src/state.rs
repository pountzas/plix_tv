use std::sync::{Arc, Mutex};

use media_core::PairingPin;
use sqlx::SqlitePool;

#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    pub lan_enabled: bool,
    pub pairing_pin: Arc<Mutex<Option<PairingPin>>>,
}

impl AppState {
    pub fn new(pool: SqlitePool) -> Self {
        Self {
            pool,
            lan_enabled: false,
            pairing_pin: Arc::new(Mutex::new(None)),
        }
    }
}
