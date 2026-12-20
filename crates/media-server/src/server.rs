use anyhow::Context;
use axum::Router;
use hyper_util::rt::TokioExecutor;
use hyper_util::server::conn::auto::Builder;
use hyper_util::service::TowerToHyperService;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use std::net::{IpAddr, SocketAddr};
use std::path::Path;
use std::time::Duration;
use tokio::net::TcpListener;
use tokio::task::JoinHandle;
use tower::Service;

use crate::tls::{load_or_generate_lan_tls, LanTlsIdentity};
use crate::{
    advertise_lan, app, server_display_name, AppState, Bonjour, MdnsAdvertiser, ServerConfig,
    ServiceInfo,
};

pub const LOOPBACK_BIND: &str = "127.0.0.1:32400";

#[must_use]
pub fn loopback_addr() -> SocketAddr {
    // Compile-time constant `LOOPBACK_BIND`; fall back to explicit localhost if parsing ever fails.
    match LOOPBACK_BIND.parse() {
        Ok(addr) => addr,
        Err(_) => SocketAddr::from((std::net::Ipv4Addr::LOCALHOST, 32400)),
    }
}

#[must_use]
pub fn parse_lan_enabled(value: Option<&str>) -> bool {
    matches!(
        value.map(|v| v.trim().to_ascii_lowercase()),
        Some(ref v) if v == "1" || v == "true"
    )
}

pub fn prepare_bind(cfg: &ServerConfig) -> anyhow::Result<SocketAddr> {
    let addr = cfg.listen_addr();
    if cfg.lan_enabled {
        if addr.ip().is_unspecified() {
            anyhow::bail!("refusing to bind LAN HTTPS on unspecified address {addr}");
        }
        if addr.ip() == IpAddr::V4(std::net::Ipv4Addr::LOCALHOST) {
            anyhow::bail!("refusing to bind LAN HTTPS on loopback address {addr}");
        }
    } else if !addr.ip().is_loopback() {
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
    media_db::ensure_media_file_migrations(&pool)
        .await
        .context("media file id migration")?;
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
    let db_for_tls = cfg
        .db_path
        .clone()
        .unwrap_or_else(|| std::path::PathBuf::from("media.db"));

    if cfg.lan_enabled {
        let tls = load_or_generate_lan_tls(&cfg.tls_dir(&db_for_tls))?;
        let lan_addr = prepare_bind(&cfg)?;

        let lan_listener = TcpListener::bind(lan_addr)
            .await
            .with_context(|| format!("bind LAN HTTPS on {lan_addr}"))?;
        let bound_port = lan_listener.local_addr().context("read LAN port")?.port();
        let loopback_addr = SocketAddr::from(([127, 0, 0, 1], bound_port));
        let loopback_listener = TcpListener::bind(loopback_addr)
            .await
            .with_context(|| format!("bind loopback HTTP on {loopback_addr}"))?;

        let lan_bound = lan_listener
            .local_addr()
            .context("read LAN bound address")?;
        let loopback_bound = loopback_listener
            .local_addr()
            .context("read loopback bound address")?;
        if !loopback_bound.ip().is_loopback() {
            anyhow::bail!("loopback listener bound to unexpected address {loopback_bound}");
        }

        let info = ServiceInfo {
            name: server_display_name(),
            host: advertise_host(lan_bound.ip()),
            port: lan_bound.port(),
            service_type: "_plix._tcp".into(),
        };
        if let Err(err) = advertise_lan(&bonjour, cfg.lan_enabled, &info) {
            log::warn!("mdns advertise failed: {}", err.0);
        }

        let state = AppState::from_config_with_tls(pool, &cfg, Some(tls.cert_sha256_hex.clone()));
        if cfg.greek_free_tv_refresh_secs > 0 {
            crate::greek_free_tv::spawn_periodic_refresh(
                state.clone(),
                Duration::from_secs(cfg.greek_free_tv_refresh_secs),
            );
        }
        let router = app(state);

        let http_handle = spawn_axum_http(loopback_listener, router.clone());
        let tls_result = serve_tls_connections(lan_listener, tls, router).await;
        http_handle.abort();
        let _ = http_handle.await;
        tls_result
    } else {
        let addr = prepare_bind(&cfg)?;

        let listener = TcpListener::bind(addr)
            .await
            .with_context(|| format!("bind media-server on {addr}"))?;
        let bound = listener.local_addr().context("read bound address")?;
        if !cfg.lan_enabled && bound.ip() != IpAddr::from([127, 0, 0, 1]) {
            anyhow::bail!("listener bound to unexpected address {bound}");
        }

        let info = ServiceInfo {
            name: server_display_name(),
            host: advertise_host(bound.ip()),
            port: bound.port(),
            service_type: "_plix._tcp".into(),
        };
        if let Err(err) = advertise_lan(&bonjour, cfg.lan_enabled, &info) {
            log::warn!("mdns advertise failed: {}", err.0);
        }

        let state = AppState::from_config(pool, &cfg);
        if cfg.greek_free_tv_refresh_secs > 0 {
            crate::greek_free_tv::spawn_periodic_refresh(
                state.clone(),
                Duration::from_secs(cfg.greek_free_tv_refresh_secs),
            );
        }
        axum::serve(
            listener,
            app(state).into_make_service_with_connect_info::<SocketAddr>(),
        )
        .await
        .context("serve media-server")?;
        Ok(())
    }
}

fn spawn_axum_http(listener: TcpListener, router: Router) -> JoinHandle<()> {
    tokio::spawn(async move {
        axum::serve(
            listener,
            router.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .await
        .ok();
    })
}

async fn serve_tls_connections(
    listener: TcpListener,
    tls: LanTlsIdentity,
    router: Router,
) -> anyhow::Result<()> {
    let acceptor = tls.acceptor;
    let make_service = router.into_make_service_with_connect_info::<SocketAddr>();

    loop {
        let (tcp, remote_addr) = listener
            .accept()
            .await
            .context("accept LAN TLS connection")?;
        let acceptor = acceptor.clone();
        let mut make_service = make_service.clone();

        tokio::spawn(async move {
            let tls_stream = match tokio::time::timeout(
                std::time::Duration::from_secs(10),
                acceptor.accept(tcp),
            )
            .await
            {
                Ok(Ok(stream)) => stream,
                Ok(Err(err)) => {
                    log::warn!("LAN TLS handshake failed: {err}");
                    return;
                }
                Err(_) => {
                    log::warn!("LAN TLS handshake timed out for {remote_addr}");
                    return;
                }
            };

            let connection_svc = match make_service.call(remote_addr).await {
                Ok(svc) => svc,
                Err(err) => {
                    log::warn!("make service for {remote_addr}: {err}");
                    return;
                }
            };

            let io = hyper_util::rt::TokioIo::new(tls_stream);
            let hyper_svc = TowerToHyperService::new(connection_svc);
            Builder::new(TokioExecutor::new())
                .serve_connection_with_upgrades(io, hyper_svc)
                .await
                .ok();
        });
    }
}

fn advertise_host(bound: IpAddr) -> String {
    if !bound.is_unspecified() {
        return bound.to_string();
    }
    crate::config::detect_lan_bind_ipv4().unwrap_or_else(|| bound.to_string())
}
