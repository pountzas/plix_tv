//! PIN generate/verify for LAN pairing (pure, no I/O).

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DeviceKind {
    Phone,
    Tv,
    Desktop,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PairingPin {
    pub pin: String,
    pub expires_at_unix: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum PairingError {
    #[error("wrong pin")]
    WrongPin,
    #[error("pin expired")]
    Expired,
}

static PIN_NONCE: AtomicU64 = AtomicU64::new(0);

pub fn new_pairing_pin(now_unix: u64, ttl_secs: u64) -> PairingPin {
    let nonce = PIN_NONCE.fetch_add(1, Ordering::Relaxed);
    let entropy = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0);
    let mixed = entropy
        .wrapping_mul(0x9E37_79B9_7F4A_7C15)
        .wrapping_add(nonce.wrapping_mul(0xBF58_476D_1CE4_E5B9))
        .wrapping_add(now_unix);
    PairingPin {
        pin: format!("{:06}", mixed % 1_000_000),
        expires_at_unix: now_unix.saturating_add(ttl_secs),
    }
}

pub fn pin_matches(
    expected: &PairingPin,
    attempt: &str,
    now_unix: u64,
) -> Result<(), PairingError> {
    if now_unix >= expected.expires_at_unix {
        return Err(PairingError::Expired);
    }
    if attempt != expected.pin {
        return Err(PairingError::WrongPin);
    }
    Ok(())
}
