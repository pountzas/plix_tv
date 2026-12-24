#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use media_core::DeviceEvent;

#[test]
fn play_json_type_is_play() {
    let event = DeviceEvent::Play {
        session_id: "s1".to_string(),
        url: "/stream/abc".to_string(),
        start_position_ms: 0,
    };
    let json = serde_json::to_value(&event).expect("serialize");
    assert_eq!(json["type"], "Play");
    assert_eq!(json["sessionId"], "s1");
    assert_eq!(json["url"], "/stream/abc");
    assert_eq!(json["startPositionMs"], 0);

    let back: DeviceEvent = serde_json::from_value(json).expect("deserialize");
    assert_eq!(back, event);
}

#[test]
fn stop_json_includes_session_id() {
    let event = DeviceEvent::Stop {
        session_id: "sess-a".to_string(),
    };
    let json = serde_json::to_value(&event).expect("serialize");
    assert_eq!(
        json,
        serde_json::json!({
            "type": "Stop",
            "sessionId": "sess-a",
        })
    );

    let back: DeviceEvent = serde_json::from_value(json).expect("deserialize");
    assert_eq!(back, event);
}
