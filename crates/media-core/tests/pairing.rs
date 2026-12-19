#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use media_core::{new_pairing_pin, pin_matches, PairingError, PairingPin};

#[test]
fn accepts_correct_pin_before_expiry() {
    let pin = PairingPin {
        pin: "123456".into(),
        expires_at_unix: 1000,
    };
    assert!(pin_matches(&pin, "123456", 999).is_ok());
}

#[test]
fn rejects_wrong_pin() {
    let pin = PairingPin {
        pin: "123456".into(),
        expires_at_unix: 1000,
    };
    assert_eq!(
        pin_matches(&pin, "000000", 999),
        Err(PairingError::WrongPin)
    );
}

#[test]
fn rejects_expired_pin_at_or_after_expiry() {
    let pin = PairingPin {
        pin: "123456".into(),
        expires_at_unix: 1000,
    };
    assert_eq!(
        pin_matches(&pin, "123456", 1000),
        Err(PairingError::Expired)
    );
    assert_eq!(
        pin_matches(&pin, "123456", 1001),
        Err(PairingError::Expired)
    );
}

#[test]
fn new_pairing_pin_is_six_digits_with_ttl_expiry() {
    let pin = new_pairing_pin(1_700_000_000, 300);
    assert_eq!(pin.pin.len(), 6);
    assert!(pin.pin.chars().all(|c| c.is_ascii_digit()));
    assert_eq!(pin.expires_at_unix, 1_700_000_300);
}

#[test]
fn new_pairing_pin_is_not_deterministic_from_timestamp() {
    let a = new_pairing_pin(1_700_000_000, 300);
    let b = new_pairing_pin(1_700_000_000, 300);
    assert_ne!(a.pin, b.pin, "OS RNG should vary consecutive pins");
}
