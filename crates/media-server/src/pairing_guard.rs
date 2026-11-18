use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// Wrong PIN attempts before the active pairing code is cleared.
pub const MAX_PAIRING_PIN_FAILURES: u32 = 5;

const BACKOFF_BASE: Duration = Duration::from_secs(1);
const BACKOFF_MAX: Duration = Duration::from_secs(30);

#[derive(Debug, Default)]
pub struct PairingGuard {
    failure_count: u32,
    per_ip: HashMap<IpAddr, IpBackoff>,
}

#[derive(Debug, Default)]
struct IpBackoff {
    failures: u32,
    blocked_until: Option<Instant>,
}

impl PairingGuard {
    pub fn reset_for_new_pin(&mut self) {
        self.failure_count = 0;
        self.per_ip.clear();
    }

    pub fn retry_after(&self, ip: IpAddr) -> Option<Instant> {
        if self.failure_count < MAX_PAIRING_PIN_FAILURES {
            return None;
        }
        self.per_ip
            .get(&ip)
            .and_then(|entry| entry.blocked_until.filter(|until| Instant::now() < *until))
    }

    /// Records a failed attempt. Returns whether the pairing PIN must be cleared.
    pub fn record_failure(&mut self, ip: IpAddr) -> bool {
        self.failure_count = self.failure_count.saturating_add(1);
        let entry = self.per_ip.entry(ip).or_default();
        entry.failures = entry.failures.saturating_add(1);
        let delay = BACKOFF_BASE.saturating_mul(entry.failures).min(BACKOFF_MAX);
        entry.blocked_until = Some(Instant::now() + delay);
        self.failure_count >= MAX_PAIRING_PIN_FAILURES
    }
}

pub type SharedPairingGuard = Arc<Mutex<PairingGuard>>;

pub fn new_shared_pairing_guard() -> SharedPairingGuard {
    Arc::new(Mutex::new(PairingGuard::default()))
}
