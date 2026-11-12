use std::net::SocketAddr;
use std::path::{Path, PathBuf};

pub struct ServerConfig {
    pub bind_host: String,
    pub port: u16,
    pub lan_enabled: bool,
    /// Directory for poster files. `None` keeps posters in memory for tests.
    pub poster_dir: Option<PathBuf>,
    /// TMDB v4 API Read Access Token. `None`, blank, or a rejected token skips artwork.
    pub tmdb_api_key: Option<String>,
}

/// Posters live beside the sqlite file: `.../media.db` → `.../posters`.
pub fn poster_dir_for(db_path: &Path) -> PathBuf {
    match db_path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join("posters"),
        _ => PathBuf::from("posters"),
    }
}

impl ServerConfig {
    pub fn listen_addr(&self) -> SocketAddr {
        let host = if self.lan_enabled {
            "0.0.0.0"
        } else {
            self.bind_host.as_str()
        };
        format!("{host}:{}", self.port)
            .parse()
            .expect("ServerConfig must produce a valid socket address")
    }
}

#[cfg(test)]
mod tests {
    use std::path::{Path, PathBuf};

    use super::poster_dir_for;

    #[test]
    fn poster_dir_sits_beside_the_database() {
        assert_eq!(
            poster_dir_for(Path::new(r"C:\data\media.db")),
            PathBuf::from(r"C:\data\posters")
        );
        assert_eq!(
            poster_dir_for(Path::new("media.db")),
            PathBuf::from("posters")
        );
    }
}
