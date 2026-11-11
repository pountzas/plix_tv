use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use media_core::PairingPin;
use sqlx::SqlitePool;

use crate::hub::DeviceHub;
use crate::ServerConfig;

/// Session id → target device id. `None` means the session was local (no TV to command).
pub type SessionTargets = Arc<Mutex<HashMap<String, Option<String>>>>;

#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    pub lan_enabled: bool,
    pub pairing_pin: Arc<Mutex<Option<PairingPin>>>,
    pub hub: DeviceHub,
    pub sessions: SessionTargets,
}

impl AppState {
    pub fn new(pool: SqlitePool) -> Self {
        Self {
            pool,
            lan_enabled: false,
            pairing_pin: Arc::new(Mutex::new(None)),
            hub: DeviceHub::new(),
            sessions: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn from_config(pool: SqlitePool, cfg: &ServerConfig) -> Self {
        Self {
            pool,
            lan_enabled: cfg.lan_enabled,
            pairing_pin: Arc::new(Mutex::new(None)),
            hub: DeviceHub::new(),
            sessions: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}
