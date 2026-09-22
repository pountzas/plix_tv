use media_core::{decide_direct_play, PlaybackMode};

#[test]
fn decide_direct_play_when_file_exists() {
    let plan = decide_direct_play(true, "abc");
    assert_eq!(plan.mode, PlaybackMode::DirectPlay);
    assert_eq!(plan.url_path.as_deref(), Some("/stream/abc"));
}

#[test]
fn decide_unavailable_when_missing() {
    let plan = decide_direct_play(false, "abc");
    assert_eq!(plan.mode, PlaybackMode::Unavailable);
    assert_eq!(plan.url_path, None);
    assert_eq!(plan.reason.as_deref(), Some("file_not_found"));
}
