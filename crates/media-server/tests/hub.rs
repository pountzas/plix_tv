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
use std::time::Duration;

use media_core::DeviceEvent;
use media_server::DeviceHub;

#[tokio::test]
async fn hub_delivers_play() {
    let hub = DeviceHub::new();
    let mut rx = hub.connect("tv1");
    hub.send(
        "tv1",
        DeviceEvent::Play {
            session_id: "s1".to_string(),
            url: "/stream/abc".to_string(),
            start_position_ms: 0,
        },
    )
    .await
    .expect("send play");

    let event = rx.recv().await.expect("play event");
    assert_eq!(
        event,
        DeviceEvent::Play {
            session_id: "s1".to_string(),
            url: "/stream/abc".to_string(),
            start_position_ms: 0,
        }
    );
}

#[tokio::test]
async fn send_to_unknown_device_is_not_connected() {
    let hub = DeviceHub::new();
    let err = hub
        .send("tv-missing", DeviceEvent::Pause)
        .await
        .expect_err("missing device");
    assert_eq!(err, media_server::HubError::NotConnected);
}

#[tokio::test]
async fn pause_follows_play() {
    let hub = DeviceHub::new();
    let mut rx = hub.connect("tv1");
    hub.send(
        "tv1",
        DeviceEvent::Play {
            session_id: "s1".to_string(),
            url: "/stream/abc".to_string(),
            start_position_ms: 0,
        },
    )
    .await
    .expect("play");
    hub.send("tv1", DeviceEvent::Pause).await.expect("pause");

    assert!(matches!(rx.recv().await, Some(DeviceEvent::Play { .. })));
    assert_eq!(rx.recv().await, Some(DeviceEvent::Pause));
}

#[tokio::test]
async fn send_queues_for_poll_after_sse_disconnects() {
    let hub = DeviceHub::with_poll_grace(Duration::from_mins(1));
    let rx = hub.connect("tv1");
    hub.record_poll("tv1");
    drop(rx);

    hub.send(
        "tv1",
        DeviceEvent::Play {
            session_id: "s1".to_string(),
            url: "/stream/abc".to_string(),
            start_position_ms: 0,
        },
    )
    .await
    .expect("poll fallback should accept the cast");

    let events = hub.drain_poll_queue("tv1");
    assert_eq!(events.len(), 1);
    assert!(matches!(events[0], DeviceEvent::Play { .. }));
}
