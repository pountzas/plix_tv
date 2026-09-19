use std::path::Path;

use media_core::{FakeProbe, Probe, ProbeResult, VideoStream};

#[test]
fn probe_result_from_ffprobe_json_reads_h264_aac() {
    let json = r#"{
        "streams": [
            { "index": 0, "codec_type": "video", "codec_name": "h264" },
            { "index": 1, "codec_type": "audio", "codec_name": "aac" }
        ]
    }"#;

    let result = media_core::probe_result_from_ffprobe_json(json).expect("valid ffprobe json");
    assert_eq!(result.video.len(), 1);
    assert_eq!(result.video[0].codec, "h264");
    assert_eq!(result.audio.len(), 1);
    assert_eq!(result.audio[0].codec, "aac");
}

#[test]
fn fake_probe_returns_canned_probe_result() {
    let canned = ProbeResult {
        container: "matroska".to_string(),
        duration_ms: Some(120_000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".to_string(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![],
        subtitles: vec![],
    };
    let probe = FakeProbe::new(canned.clone());
    let got = probe.probe(Path::new("ignored.mkv")).expect("fake probe ok");
    assert_eq!(got, canned);
}
