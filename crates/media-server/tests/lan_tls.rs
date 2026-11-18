use std::sync::Arc;
use std::time::Duration;

use media_server::{
    connect_pool, load_or_generate_lan_tls, rustls_client_config_pinned, serve_with, FakeBonjour,
    ServerConfig,
};
use tokio_rustls::rustls::pki_types::ServerName;

/// Secondary loopback address (distinct from 127.0.0.1) for LAN HTTPS in tests.
const TEST_LAN_HOST: &str = "127.0.0.2";

async fn wait_for_tcp(host_port: &str) {
    let deadline = tokio::time::Instant::now() + Duration::from_secs(10);
    while tokio::time::Instant::now() < deadline {
        if tokio::net::TcpStream::connect(host_port).await.is_ok() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    panic!("no listener on {host_port}");
}

#[tokio::test]
async fn lan_listener_serves_tls_and_rejects_unpinned_cert() {
    let dir = tempfile::tempdir().expect("tempdir");
    let db = dir.path().join("media.db");
    let tls = load_or_generate_lan_tls(dir.path()).expect("tls");

    let mut cfg = ServerConfig::test_lan(TEST_LAN_HOST, 0);
    cfg.lan_tls_dir = Some(dir.path().to_path_buf());
    cfg.db_path = Some(db.clone());

    let bonjour = FakeBonjour::default();
    let server = tokio::spawn(serve_with(
        connect_pool(&db).await.expect("pool"),
        cfg,
        bonjour.clone(),
    ));

    tokio::time::timeout(Duration::from_secs(5), bonjour.wait_settled())
        .await
        .expect("server should advertise");
    let port = bonjour.last().expect("bound port").port;
    let lan_addr = format!("{TEST_LAN_HOST}:{port}");
    wait_for_tcp(&lan_addr).await;

    let pinned = rustls_client_config_pinned(&tls.cert_sha256_hex).expect("pinned client");
    let connector = tokio_rustls::TlsConnector::from(Arc::new(pinned));
    let stream = tokio::net::TcpStream::connect(&lan_addr).await.expect("tcp");
    let server_name = ServerName::try_from("plix.local").expect("sni");
    connector
        .connect(server_name.to_owned(), stream)
        .await
        .expect("pinned tls ok");

    let wrong = rustls_client_config_pinned(&"00".repeat(32)).expect("wrong client");
    let wrong_connector = tokio_rustls::TlsConnector::from(Arc::new(wrong));
    let stream = tokio::net::TcpStream::connect(&lan_addr).await.expect("tcp");
    let err = wrong_connector
        .connect(server_name, stream)
        .await
        .expect_err("unpinned client must fail");
    assert!(
        err.to_string().to_ascii_lowercase().contains("cert")
            || err.to_string().contains("ApplicationVerificationFailure")
            || err.to_string().contains("InvalidCertificate"),
        "unexpected error: {err}"
    );

    server.abort();
}

#[tokio::test]
async fn lan_https_health_returns_json() {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    let dir = tempfile::tempdir().expect("tempdir");
    let db = dir.path().join("media.db");
    let tls = load_or_generate_lan_tls(dir.path()).expect("tls");

    let mut cfg = ServerConfig::test_lan(TEST_LAN_HOST, 0);
    cfg.lan_tls_dir = Some(dir.path().to_path_buf());
    cfg.db_path = Some(db.clone());

    let bonjour = FakeBonjour::default();
    let server = tokio::spawn(serve_with(
        connect_pool(&db).await.expect("pool"),
        cfg,
        bonjour.clone(),
    ));
    tokio::time::timeout(Duration::from_secs(5), bonjour.wait_settled())
        .await
        .expect("server should advertise");
    let port = bonjour.last().expect("bound port").port;
    let lan_addr = format!("{TEST_LAN_HOST}:{port}");

    let pinned = rustls_client_config_pinned(&tls.cert_sha256_hex).expect("pinned client");
    let connector = tokio_rustls::TlsConnector::from(Arc::new(pinned));
    let stream = tokio::net::TcpStream::connect(&lan_addr).await.expect("tcp");
    let server_name = ServerName::try_from("plix.local").expect("sni");
    let mut tls_stream = connector
        .connect(server_name, stream)
        .await
        .expect("tls");
    tls_stream
        .write_all(
            format!(
                "GET /health HTTP/1.1\r\nHost: {TEST_LAN_HOST}:{port}\r\nConnection: close\r\n\r\n"
            )
            .as_bytes(),
        )
        .await
        .expect("write");
    let mut body = String::new();
    tls_stream.read_to_string(&mut body).await.expect("read");
    assert!(body.contains("ok"));

    server.abort();
}

#[test]
fn listen_addr_is_the_chosen_interface_not_unspecified() {
    let cfg = ServerConfig::test_lan("10.0.0.8", 32400);
    let addr = cfg.listen_addr();
    assert!(!addr.ip().is_unspecified());
    assert_eq!(addr.to_string(), "10.0.0.8:32400");
}