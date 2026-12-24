use std::net::{IpAddr, SocketAddr};
use std::path::{Path, PathBuf};

pub struct ServerConfig {
    pub bind_host: String,
    /// When LAN is on, listen for HTTPS on this address (never `0.0.0.0`).
    pub lan_bind_host: Option<String>,
    pub port: u16,
    pub lan_enabled: bool,
    /// Directory for poster files. `None` keeps posters in memory for tests.
    pub poster_dir: Option<PathBuf>,
    /// Directory for memory thumbnail JPEGs. `None` keeps thumbnails in memory for tests.
    pub thumbnails_dir: Option<PathBuf>,
    /// TMDB v4 API Read Access Token. `None`, blank, or a rejected token skips artwork.
    pub tmdb_api_key: Option<String>,
    /// Directory holding `lan-cert.pem` / `lan-key.pem`. Defaults beside the sqlite file in production.
    pub lan_tls_dir: Option<PathBuf>,
    /// Directory for OTA manifests and APKs. Defaults beside the sqlite file.
    pub updates_dir: Option<PathBuf>,
    /// Sqlite path used to locate TLS material when `lan_tls_dir` is unset.
    pub db_path: Option<PathBuf>,
    /// Periodic refresh interval for Greek free TV libraries (`0` disables the job).
    pub greek_free_tv_refresh_secs: u64,
}

pub const DEFAULT_GREEK_FREE_TV_REFRESH_SECS: u64 = 21_600;

/// Parses `PLIX_GREEK_FREE_TV_REFRESH_SECS`. `0` disables periodic refresh; invalid values default.
#[must_use]
pub fn parse_greek_free_tv_refresh_secs(value: Option<&str>) -> u64 {
    let Some(raw) = value.map(str::trim).filter(|v| !v.is_empty()) else {
        return DEFAULT_GREEK_FREE_TV_REFRESH_SECS;
    };
    raw.parse::<u64>()
        .unwrap_or(DEFAULT_GREEK_FREE_TV_REFRESH_SECS)
}

/// Posters live beside the sqlite file: `.../media.db` → `.../posters`.
#[must_use]
pub fn poster_dir_for(db_path: &Path) -> PathBuf {
    match db_path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join("posters"),
        _ => PathBuf::from("posters"),
    }
}

/// Memory thumbnails live beside the sqlite file: `.../media.db` → `.../thumbnails`.
#[must_use]
pub fn thumbnails_dir_for(db_path: &Path) -> PathBuf {
    match db_path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join("thumbnails"),
        _ => PathBuf::from("thumbnails"),
    }
}

/// App update bundles live beside the sqlite file: `.../media.db` → `.../updates`.
#[must_use]
pub fn updates_dir_for(db_path: &Path) -> PathBuf {
    match db_path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join("updates"),
        _ => PathBuf::from("updates"),
    }
}

impl ServerConfig {
    #[must_use]
    pub fn listen_addr(&self) -> SocketAddr {
        let host = if self.lan_enabled {
            self.lan_bind_host
                .as_deref()
                .unwrap_or(self.bind_host.as_str())
        } else {
            self.bind_host.as_str()
        };
        match host.parse::<std::net::IpAddr>() {
            Ok(ip) => SocketAddr::from((ip, self.port)),
            Err(_) => SocketAddr::from((std::net::Ipv4Addr::LOCALHOST, self.port)),
        }
    }

    #[must_use]
    pub fn loopback_listen_addr(&self) -> SocketAddr {
        SocketAddr::from((std::net::Ipv4Addr::LOCALHOST, self.port))
    }

    #[must_use]
    pub fn tls_dir(&self, db_path: &Path) -> PathBuf {
        self.lan_tls_dir
            .clone()
            .unwrap_or_else(|| crate::tls::tls_storage_dir(db_path))
    }
}

/// Best-effort primary outbound IPv4 for binding HTTPS on the LAN interface.
#[must_use]
pub fn detect_lan_bind_ipv4() -> Option<String> {
    let socket = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("192.168.1.1:9").ok()?;
    let addr = socket.local_addr().ok()?;
    let IpAddr::V4(ip) = addr.ip() else {
        return None;
    };
    if ip.is_unspecified() || ip.is_loopback() {
        return None;
    }
    Some(ip.to_string())
}

#[must_use]
pub fn default_lan_bind_host() -> Option<String> {
    detect_lan_bind_ipv4()
}

impl ServerConfig {
    #[must_use]
    pub fn test_loopback(port: u16) -> Self {
        Self {
            bind_host: "127.0.0.1".into(),
            lan_bind_host: None,
            port,
            lan_enabled: false,
            poster_dir: None,
            thumbnails_dir: None,
            tmdb_api_key: None,
            lan_tls_dir: None,
            updates_dir: None,
            db_path: None,
            greek_free_tv_refresh_secs: 0,
        }
    }

    #[must_use]
    pub fn test_lan(bind_host: &str, port: u16) -> Self {
        Self {
            bind_host: "127.0.0.1".into(),
            lan_bind_host: Some(bind_host.into()),
            port,
            lan_enabled: true,
            poster_dir: None,
            thumbnails_dir: None,
            tmdb_api_key: None,
            lan_tls_dir: None,
            updates_dir: None,
            db_path: None,
            greek_free_tv_refresh_secs: 0,
        }
    }
}

#[cfg(test)]
mod tests {
    use std::path::{Path, PathBuf};

    use super::{
        parse_greek_free_tv_refresh_secs, poster_dir_for, DEFAULT_GREEK_FREE_TV_REFRESH_SECS,
    };

    #[test]
    fn poster_dir_sits_beside_the_database() {
        let data = Path::new("data");
        assert_eq!(poster_dir_for(&data.join("media.db")), data.join("posters"));
        assert_eq!(
            poster_dir_for(Path::new("media.db")),
            PathBuf::from("posters")
        );
    }

    #[test]
    fn greek_free_tv_refresh_secs_defaults_to_six_hours() {
        assert_eq!(
            parse_greek_free_tv_refresh_secs(None),
            DEFAULT_GREEK_FREE_TV_REFRESH_SECS
        );
        assert_eq!(parse_greek_free_tv_refresh_secs(Some("0")), 0);
        assert_eq!(parse_greek_free_tv_refresh_secs(Some("120")), 120);
    }

    #[test]
    fn updates_dir_sits_beside_the_database() {
        let data = Path::new("data");
        assert_eq!(
            super::updates_dir_for(&data.join("media.db")),
            data.join("updates")
        );
        assert_eq!(
            super::updates_dir_for(Path::new("media.db")),
            PathBuf::from("updates")
        );
    }
}
