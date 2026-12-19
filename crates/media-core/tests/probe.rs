#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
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
fn probe_result_maps_mov_mp4_format_name_to_mp4() {
    let json = r#"{"streams":[{"index":0,"codec_type":"video","codec_name":"h264"}],"format":{"format_name":"mov,mp4,m4a,3gp,3g2,mj2"}}"#;
    let result = media_core::probe_result_from_ffprobe_json(json).expect("json");
    assert_eq!(result.container, "mp4");
}

#[test]
fn probe_result_maps_matroska_format_name_to_mkv() {
    let json = r#"{"streams":[{"index":0,"codec_type":"video","codec_name":"hevc"}],"format":{"format_name":"matroska,webm"}}"#;
    let result = media_core::probe_result_from_ffprobe_json(json).expect("json");
    assert_eq!(result.container, "mkv");
}

#[test]
fn probe_result_ignores_attached_cover_art() {
    let json = r#"{"streams":[
        {"index":0,"codec_type":"audio","codec_name":"mp3"},
        {"index":1,"codec_type":"video","codec_name":"mjpeg","disposition":{"attached_pic":1}}
    ],"format":{"format_name":"mp3"}}"#;
    let result = media_core::probe_result_from_ffprobe_json(json).expect("json");
    assert_eq!(result.video.len(), 0);
    assert_eq!(result.audio.len(), 1);
}

#[test]
fn probe_result_from_ffprobe_json_reads_real_ffprobe_shape() {
    let json = r#"{
        "format": {
            "format_name": "matroska,webm",
            "duration": "10200.042000"
        },
        "streams": [
            {
                "index": 0,
                "codec_type": "video",
                "codec_name": "h264",
                "width": 1920,
                "height": 1080
            },
            {
                "index": 1,
                "codec_type": "audio",
                "codec_name": "ac3",
                "channels": 6,
                "tags": { "language": "eng" }
            },
            {
                "index": 2,
                "codec_type": "subtitle",
                "codec_name": "subrip",
                "tags": { "language": "ell" }
            }
        ]
    }"#;
    let result = media_core::probe_result_from_ffprobe_json(json).expect("json");
    assert_eq!(result.container, "mkv");
    assert_eq!(result.duration_ms, Some(10_200_042));
    assert_eq!(result.video[0].width, Some(1920));
    assert_eq!(result.video[0].height, Some(1080));
    assert_eq!(result.audio[0].channels, Some(6));
    assert_eq!(result.audio[0].language.as_deref(), Some("eng"));
    assert_eq!(result.subtitles[0].language.as_deref(), Some("ell"));
}

#[test]
fn probe_result_from_ffprobe_json_drops_und_language_tag() {
    let json = r#"{
        "streams": [
            {
                "index": 1,
                "codec_type": "audio",
                "codec_name": "aac",
                "tags": { "language": "und" }
            }
        ]
    }"#;
    let result = media_core::probe_result_from_ffprobe_json(json).expect("json");
    assert_eq!(result.audio[0].language, None);
}

#[test]
fn probe_result_from_ffprobe_json_reads_audio_channel_count() {
    let json = r#"{
        "streams": [
            { "index": 1, "codec_type": "audio", "codec_name": "ac3", "channels": 6 }
        ]
    }"#;
    let result = media_core::probe_result_from_ffprobe_json(json).expect("json");
    assert_eq!(result.audio.len(), 1);
    assert_eq!(result.audio[0].channels, Some(6));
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
    let got = probe
        .probe(Path::new("ignored.mkv"))
        .expect("fake probe ok");
    assert_eq!(got, canned);
}
