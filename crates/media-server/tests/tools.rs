#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::panic,
    clippy::too_many_lines,
    clippy::items_after_statements,
    clippy::unreadable_literal,
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss,
    clippy::used_underscore_binding
)] // Integration tests assert HTTP/DB behavior with expect/unwrap and long fixtures.
use std::fs;

use media_core::HwAccel;
use media_server::resolve_tool;

#[test]
fn resolve_tool_finds_ffmpeg_and_ffprobe_beside_the_server() {
    let dir = tempfile::tempdir().expect("tempdir");
    let ffmpeg = dir.path().join("ffmpeg.exe");
    let ffprobe = dir.path().join("ffprobe.exe");
    fs::write(&ffmpeg, b"ffmpeg").expect("write ffmpeg");
    fs::write(&ffprobe, b"ffprobe").expect("write ffprobe");

    assert_eq!(resolve_tool("ffmpeg", Some(dir.path())), ffmpeg);
    assert_eq!(resolve_tool("ffprobe", Some(dir.path())), ffprobe);
}

#[test]
fn resolve_tool_prefers_a_binary_beside_the_server() {
    let dir = tempfile::tempdir().expect("tempdir");
    let bundled = dir.path().join("ffmpeg.exe");
    fs::write(&bundled, b"fake").expect("write");

    let resolved = resolve_tool("ffmpeg", Some(dir.path()));
    assert_eq!(resolved, bundled);

    let missing = resolve_tool("ffprobe", Some(dir.path()));
    assert_eq!(missing, std::path::PathBuf::from("ffprobe"));
}

#[test]
fn encoder_list_keeps_nvenc_and_qsv_only() {
    let listed = media_server::encoders_from_ffmpeg_list(
        " V..... libx264\n V..... h264_nvenc\n V..... h264_qsv\n",
    );
    assert!(listed.contains("h264_nvenc"));
    assert!(listed.contains("h264_qsv"));
    assert!(!listed.contains("libx264"));
    assert_eq!(HwAccel::Nvenc.resolve(&listed), HwAccel::Nvenc);
    let empty = std::collections::HashSet::new();
    assert_eq!(HwAccel::Nvenc.resolve(&empty), HwAccel::None);
}
