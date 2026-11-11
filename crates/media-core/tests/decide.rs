use media_core::{
    decide, AudioStream, ClientCapabilities, PlaybackMode, ProbeResult, VideoStream,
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
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::DirectPlay);
    assert_eq!(plan.url_path.as_deref(), Some("/stream/m1"));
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
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Transcode);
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
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::Remux);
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
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec![],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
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
        }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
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
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::DirectPlay);
}
