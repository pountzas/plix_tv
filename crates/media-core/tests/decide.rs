#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use media_core::{
    decide, probe_result_from_ffprobe_json, AudioStream, ClientCapabilities, HwAccel, PlaybackMode,
    ProbeResult, VideoStream,
};

#[test]
fn h264_aac_mp4_direct_plays_on_h264_aac_mp4_client() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        ..Default::default()
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::DirectPlay);
    assert_eq!(plan.url_path.as_deref(), Some("/stream/m1"));
    assert_eq!(plan.video_encoder, None);
}

#[test]
fn hevc_video_on_h264_only_client_transcodes() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream {
            index: 0,
            codec: "hevc".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        ..Default::default()
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Transcode);
}

#[test]
fn transcode_with_default_hw_accel_uses_libx264() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream {
            index: 0,
            codec: "hevc".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        hw_accel: HwAccel::None,
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Transcode);
    assert_eq!(plan.video_encoder.as_deref(), Some("libx264"));
}

#[test]
fn transcode_with_nvenc_uses_h264_nvenc() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream {
            index: 0,
            codec: "hevc".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        hw_accel: HwAccel::Nvenc,
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Transcode);
    assert_eq!(plan.video_encoder.as_deref(), Some("h264_nvenc"));
}

#[test]
fn transcode_with_qsv_uses_h264_qsv() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream {
            index: 0,
            codec: "hevc".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        hw_accel: HwAccel::Qsv,
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Transcode);
    assert_eq!(plan.video_encoder.as_deref(), Some("h264_qsv"));
}

#[test]
fn h264_aac_mkv_remuxes_for_mp4_only_client() {
    let file = ProbeResult {
        container: "mkv".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        ..Default::default()
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Remux);
    assert_eq!(plan.video_encoder, None);
}

#[test]
fn empty_video_caps_is_unavailable_no_video_codec() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec![],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        ..Default::default()
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Unavailable);
    assert_eq!(plan.reason.as_deref(), Some("no_video_codec"));
}

#[test]
fn h264_ac3_mp4_transcodes_for_aac_only_client() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "ac3".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        ..Default::default()
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Transcode);
}

#[test]
fn h264_mp4_without_audio_direct_plays() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        ..Default::default()
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::DirectPlay);
}

#[test]
fn aac_mp4_without_video_direct_plays() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![],
        audio: vec![AudioStream {
            index: 0,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        ..Default::default()
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::DirectPlay);
    assert_eq!(plan.url_path.as_deref(), Some("/stream/m1"));
    assert_eq!(plan.video_encoder, None);
}

#[test]
fn aac_mkv_without_video_remuxes_for_mp4_only_client() {
    let file = ProbeResult {
        container: "mkv".into(),
        duration_ms: Some(1000),
        video: vec![],
        audio: vec![AudioStream {
            index: 0,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        ..Default::default()
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Remux);
    assert_eq!(plan.url_path, None);
    assert_eq!(plan.video_encoder, None);
}

#[test]
fn flac_without_video_is_unavailable_without_a_video_encoder() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![],
        audio: vec![AudioStream {
            index: 0,
            codec: "flac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        hw_accel: HwAccel::Nvenc,
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Unavailable);
    assert_eq!(plan.reason.as_deref(), Some("audio_codec_unsupported"));
    assert_eq!(plan.video_encoder, None);
    assert_eq!(plan.hw_accel, HwAccel::None);
}

#[test]
fn m4a_with_cover_art_direct_plays() {
    let json = r#"{"streams":[
        {"index":0,"codec_type":"audio","codec_name":"aac"},
        {"index":1,"codec_type":"video","codec_name":"mjpeg","disposition":{"attached_pic":1}}
    ],"format":{"format_name":"mov,mp4,m4a,3gp,3g2,mj2"}}"#;
    let file = probe_result_from_ffprobe_json(json).expect("json");
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        ..Default::default()
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::DirectPlay);
    assert_eq!(plan.url_path.as_deref(), Some("/stream/m1"));
    assert_eq!(plan.video_encoder, None);
}

#[test]
fn decide_includes_primary_video_height_when_present() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".into(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "aac".into(),
            language: None,
            channels: None,
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
        ..Default::default()
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.video_height, Some(1080));
}
