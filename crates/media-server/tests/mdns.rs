use media_server::{Bonjour, FakeBonjour, MdnsError, ServiceInfo};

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
    fn advertise(
        &self,
        _info: &ServiceInfo,
    ) -> Result<(), MdnsError> {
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
        ServerConfig {
            bind_host: "127.0.0.1".into(),
            port: 0,
            lan_enabled: false,
            poster_dir: None,
            tmdb_api_key: None,
        },
        off.clone(),
    ));
    tokio::time::timeout(Duration::from_secs(5), off.wait_settled())
        .await
        .expect("lan off should settle");
    assert!(off.last().is_none());
    server.abort();

    let on = FakeBonjour::default();
    let pool = connect_pool(&db).await.expect("pool");
    let server = tokio::spawn(serve_with(
        pool,
        ServerConfig {
            bind_host: "127.0.0.1".into(),
            port: 0,
            lan_enabled: true,
            poster_dir: None,
            tmdb_api_key: None,
        },
        on.clone(),
    ));
    tokio::time::timeout(Duration::from_secs(5), on.wait_settled())
        .await
        .expect("lan on should settle");
    let denied = tokio::spawn(serve_with(
        connect_pool(&db).await.expect("pool"),
        ServerConfig {
            bind_host: "127.0.0.1".into(),
            port: 0,
            lan_enabled: true,
            poster_dir: None,
            tmdb_api_key: None,
        },
        DenyAdvertise,
    ));
    tokio::time::sleep(Duration::from_millis(200)).await;
    assert!(
        !denied.is_finished(),
        "advertise failure must not stop the server"
    );
    denied.abort();

    let info = on.last().expect("advertised");
    assert_eq!(info.name, "Plix");
    assert_eq!(info.service_type, "_plix._tcp");
    assert!(info.port > 0);
    server.abort();
}
