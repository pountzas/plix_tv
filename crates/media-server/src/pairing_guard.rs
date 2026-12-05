use std::sync::{Arc, Mutex};

/// Wrong PIN attempts before the active pairing code is cleared.
pub const MAX_PAIRING_PIN_FAILURES: u32 = 5;

#[derive(Debug, Default)]
pub struct PairingGuard {
    failure_count: u32,
}

impl PairingGuard {
    pub fn reset_for_new_pin(&mut self) {
        self.failure_count = 0;
    }

    /// Records a failed attempt. Returns whether the pairing PIN must be cleared.
    pub fn record_failure(&mut self) -> bool {
        self.failure_count = self.failure_count.saturating_add(1);
        self.failure_count >= MAX_PAIRING_PIN_FAILURES
    }
}

pub type SharedPairingGuard = Arc<Mutex<PairingGuard>>;

pub fn new_shared_pairing_guard() -> SharedPairingGuard {
    Arc::new(Mutex::new(PairingGuard::default()))
}
