#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use media_core::HwAccel;

#[test]
fn nvenc_hw_accel_parses_as_nvenc() {
    assert_eq!(HwAccel::from_client_value(Some("nvenc")), HwAccel::Nvenc);
}

#[test]
fn qsv_hw_accel_parses_as_qsv() {
    assert_eq!(HwAccel::from_client_value(Some("qsv")), HwAccel::Qsv);
}

#[test]
fn missing_hw_accel_is_none() {
    assert_eq!(HwAccel::from_client_value(None), HwAccel::None);
}

#[test]
fn unknown_hw_accel_is_none() {
    assert_eq!(HwAccel::from_client_value(Some("cuda")), HwAccel::None);
}

#[test]
fn none_hw_accel_parses_as_none() {
    assert_eq!(HwAccel::from_client_value(Some("none")), HwAccel::None);
}
