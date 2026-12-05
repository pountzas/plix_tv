#![allow(dead_code)]

use std::net::SocketAddr;

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{header, HeaderValue, Request};

/// Tags a loopback desktop request the way `serve_with` + the desktop app send it.
#[allow(dead_code)]
pub fn local(mut req: Request<Body>) -> Request<Body> {
    req.extensions_mut()
        .insert(ConnectInfo(SocketAddr::from(([127, 0, 0, 1], 50_000))));
    if !req.headers().contains_key(header::HOST) {
        req.headers_mut()
            .insert(header::HOST, HeaderValue::from_static("127.0.0.1:32400"));
    }
    req
}

/// Bearer-authenticated LAN client (non-loopback peer).
#[allow(dead_code)]
pub fn lan_peer(mut req: Request<Body>) -> Request<Body> {
    req.extensions_mut()
        .insert(ConnectInfo(SocketAddr::from(([10, 0, 0, 8], 50_000))));
    if !req.headers().contains_key(header::HOST) {
        req.headers_mut()
            .insert(header::HOST, HeaderValue::from_static("10.0.0.8"));
    }
    req
}
