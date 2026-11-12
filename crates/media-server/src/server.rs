use std::net::{IpAddr, SocketAddr};
use std::path::Path;

use anyhow::Context;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};

use crate::{advertise_lan, app, AppState, Bonjour, MdnsAdvertiser, ServerConfig, ServiceInfo};

pub const LOOPBACK_BIND: &str = "127.0.0.1:32400";

pub fn loopback_addr() -> SocketAddr {
    LOOPBACK_BIND
        .parse()
        .expect("LOOPBACK_BIND must be a valid socket address")
}

pub fn parse_lan_enabled(value: Option<&str>) -> bool {
    match value.map(|v| v.trim().to_ascii_lowercase()) {
        Some(ref v) if v == "1" || v == "true" => true,
        _ => false,
    }
}

pub fn prepare_bind(cfg: &ServerConfig) -> anyhow::Result<SocketAddr> {
    let addr = cfg.listen_addr();
    if !cfg.lan_enabled && !addr.ip().is_loopback() {
        anyhow::bail!("refusing to bind media-server on non-loopback address {addr}");
    }
    Ok(addr)
}

pub async fn connect_pool(db_path: &Path) -> anyhow::Result<SqlitePool> {
    if let Some(parent) = db_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .with_context(|| format!("create database directory {}", parent.display()))?;
        }
    }

    let options = SqliteConnectOptions::new()
        .filename(db_path)
        .create_if_missing(true);
    let pool = SqlitePool::connect_with(options)
        .await
        .with_context(|| format!("connect sqlite at {}", db_path.display()))?;
    sqlx::migrate!("../media-db/migrations")
        .run(&pool)
        .await
        .context("run migrations")?;
    Ok(pool)
}

pub async fn serve(pool: SqlitePool, cfg: ServerConfig) -> anyhow::Result<()> {
    if cfg.lan_enabled {
        let advertiser = MdnsAdvertiser::start().map_err(|err| anyhow::anyhow!(err.0))?;
        serve_with(pool, cfg, advertiser).await
    } else {
        serve_with(pool, cfg, crate::FakeBonjour::default()).await
    }
}

pub async fn serve_with(
    pool: SqlitePool,
    cfg: ServerConfig,
    bonjour: impl Bonjour,
) -> anyhow::Result<()> {
    let addr = prepare_bind(&cfg)?;

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .with_context(|| format!("bind media-server on {addr}"))?;
    let bound = listener.local_addr().context("read bound address")?;
    if !cfg.lan_enabled && bound.ip() != IpAddr::from([127, 0, 0, 1]) {
        anyhow::bail!("listener bound to unexpected address {bound}");
    }

    let info = ServiceInfo {
        name: "Plix".into(),
        host: advertise_host(bound.ip()),
        port: bound.port(),
        service_type: "_plix._tcp".into(),
    };
    if let Err(err) = advertise_lan(&bonjour, cfg.lan_enabled, &info) {
        eprintln!("mdns advertise failed: {}", err.0);
    }

    let state = AppState::from_config(pool, &cfg);
    axum::serve(
        listener,
        app(state).into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await
    .context("serve media-server")?;
    Ok(())
}

fn advertise_host(bound: IpAddr) -> String {
    if !bound.is_unspecified() {
        return bound.to_string();
    }
    let socket = std::net::UdpSocket::bind("0.0.0.0:0").ok();
    if let Some(socket) = socket {
        if socket.connect("192.168.1.1:9").is_ok() {
            if let Ok(addr) = socket.local_addr() {
                if !addr.ip().is_unspecified() {
                    return addr.ip().to_string();
                }
            }
        }
    }
    "127.0.0.1".into()
}
