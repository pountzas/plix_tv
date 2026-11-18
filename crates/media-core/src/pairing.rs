//! PIN generate/verify for LAN pairing.

use getrandom::fill;
use subtle::ConstantTimeEq;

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

const PIN_DIGITS: u32 = 6;
const PIN_MODULUS: u32 = 1_000_000;

pub fn new_pairing_pin(now_unix: u64, ttl_secs: u64) -> PairingPin {
    let mut random = [0u8; 4];
    fill(&mut random).expect("OS random bytes for pairing PIN");
    let value = u32::from_le_bytes(random) % PIN_MODULUS;
    PairingPin {
        pin: format!("{value:06}"),
        expires_at_unix: now_unix.saturating_add(ttl_secs),
    }
}

fn pin_strings_equal(expected: &str, attempt: &str) -> bool {
    if expected.len() != PIN_DIGITS as usize || attempt.len() != PIN_DIGITS as usize {
        return false;
    }
    expected.as_bytes().ct_eq(attempt.as_bytes()).into()
}

pub fn pin_matches(
    expected: &PairingPin,
    attempt: &str,
    now_unix: u64,
) -> Result<(), PairingError> {
    if now_unix >= expected.expires_at_unix {
        return Err(PairingError::Expired);
    }
    if !pin_strings_equal(&expected.pin, attempt) {
        return Err(PairingError::WrongPin);
    }
    Ok(())
}
