use std::fs;

use media_server::resolve_tool;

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
