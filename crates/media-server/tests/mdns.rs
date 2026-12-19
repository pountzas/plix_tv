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
use media_server::{server_display_name, Bonjour, FakeBonjour, MdnsError, ServiceInfo};

#[test]
fn fake_bonjour_records_last_service() {
    let bonjour = FakeBonjour::default();
    let info = ServiceInfo {
        name: "Plix".into(),
        host: "192.168.1.5".into(),
        port: 32400,
        service_type: "_plix._tcp".into(),
    };

    bonjour.advertise(&info).expect("advertise");

    assert_eq!(bonjour.last(), Some(info));
}

#[test]
fn advertise_lan_skips_when_lan_disabled() {
    let bonjour = FakeBonjour::default();
    let info = ServiceInfo {
        name: "Plix".into(),
        host: "192.168.1.5".into(),
        port: 32400,
        service_type: "_plix._tcp".into(),
    };

    advertise_lan(&bonjour, false, &info).expect("skip");
    assert_eq!(bonjour.last(), None);

    advertise_lan(&bonjour, true, &info).expect("advertise");
    assert_eq!(bonjour.last(), Some(info));
}

struct DenyAdvertise;

impl Bonjour for DenyAdvertise {
    fn advertise(&self, _info: &ServiceInfo) -> Result<(), MdnsError> {
        Err(MdnsError("down".into()))
    }
}

fn advertise_lan(
    bonjour: &impl Bonjour,
    lan_enabled: bool,
    info: &ServiceInfo,
) -> Result<(), MdnsError> {
    media_server::advertise_lan(bonjour, lan_enabled, info)
}

#[cfg_attr(target_os = "macos", ignore = "127.0.0.2 is not on lo0 by default")]
#[tokio::test]
async fn serve_advertises_bound_port_only_when_lan_enabled() {
    use std::time::Duration;

    use media_server::{connect_pool, serve_with, ServerConfig};

    let dir = tempfile::tempdir().expect("tempdir");
    let db = dir.path().join("media.db");

    let off = FakeBonjour::default();
    let pool = connect_pool(&db).await.expect("pool");
    let server = tokio::spawn(serve_with(
        pool,
        ServerConfig::test_loopback(0),
        off.clone(),
    ));
    tokio::time::timeout(Duration::from_secs(5), off.wait_settled())
        .await
        .expect("lan off should settle");
    assert!(off.last().is_none());
    server.abort();

    let on = FakeBonjour::default();
    let pool = connect_pool(&db).await.expect("pool");
    let mut cfg_on = ServerConfig::test_lan("127.0.0.2", 0);
    cfg_on.lan_tls_dir = Some(dir.path().to_path_buf());
    cfg_on.db_path = Some(db.clone());
    let server = tokio::spawn(serve_with(pool, cfg_on, on.clone()));
    tokio::time::timeout(Duration::from_secs(5), on.wait_settled())
        .await
        .expect("lan on should settle");
    let mut cfg_denied = ServerConfig::test_lan("127.0.0.2", 0);
    cfg_denied.lan_tls_dir = Some(dir.path().to_path_buf());
    cfg_denied.db_path = Some(db.clone());
    let denied = tokio::spawn(serve_with(
        connect_pool(&db).await.expect("pool"),
        cfg_denied,
        DenyAdvertise,
    ));
    tokio::time::sleep(Duration::from_millis(200)).await;
    assert!(
        !denied.is_finished(),
        "advertise failure must not stop the server"
    );
    denied.abort();

    let info = on.last().expect("advertised");
    assert_eq!(info.name, server_display_name());
    assert_eq!(info.service_type, "_plix._tcp");
    assert!(info.port > 0);
    server.abort();
}
