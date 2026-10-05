use std::net::SocketAddr;

pub struct ServerConfig {
    pub bind_host: String,
    pub port: u16,
    pub lan_enabled: bool,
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
