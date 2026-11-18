use std::net::SocketAddr;

use axum::extract::{ConnectInfo, Extension, Request, State};
use axum::http::{header, StatusCode};
use axum::middleware::Next;
use axum::response::Response;
use media_db::find_device_by_token_hash;

use crate::routes::pairing::hash_token;
use crate::AppState;

/// Device that presented a valid bearer token. Loopback requests do not set this.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BearerDevice {
    pub id: String,
}

/// `require_bearer` skipped the token because the peer is trusted-local.
#[derive(Clone, Copy, Debug)]
pub struct TrustedLocal;

/// Library and scan creation are desktop-only admin actions.
pub fn require_trusted_local(trusted: Option<Extension<TrustedLocal>>) -> Result<(), StatusCode> {
    if trusted.is_some() {
        Ok(())
    } else {
        Err(StatusCode::FORBIDDEN)
    }
}

/// Trusted-local may remove any device; a bearer may unpair only itself.
pub fn authorize_delete_device(
    bearer: Option<Extension<BearerDevice>>,
    trusted: Option<Extension<TrustedLocal>>,
    device_id: &str,
) -> Result<(), StatusCode> {
    match (&bearer, &trusted) {
        (_, Some(Extension(TrustedLocal))) => Ok(()),
        (Some(Extension(device)), None) if device.id == device_id => Ok(()),
        _ => Err(StatusCode::FORBIDDEN),
    }
}

const TRUSTED_ORIGINS: &[&str] = &[
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
    "http://localhost:5173",
];

pub fn request_is_loopback(req: &Request) -> bool {
    req.extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .is_some_and(|info| info.0.ip().is_loopback())
}

/// Loopback peer, a loopback Host, and either no Origin or a desktop origin.
/// Host may include a port (`127.0.0.1:32400`), which browsers send.
pub fn request_is_trusted_local(req: &Request) -> bool {
    if !request_is_loopback(req) {
        return false;
    }
    let Some(host) = req
        .headers()
        .get(header::HOST)
        .and_then(|value| value.to_str().ok())
    else {
        return false;
    };
    if !host_is_loopback_name(host) {
        return false;
    }
    match req
        .headers()
        .get(header::ORIGIN)
        .and_then(|value| value.to_str().ok())
    {
        None => true,
        Some(origin) => TRUSTED_ORIGINS.contains(&origin),
    }
}

fn host_is_loopback_name(host: &str) -> bool {
    let name = host_without_port(host);
    name.eq_ignore_ascii_case("localhost") || name == "127.0.0.1" || name == "[::1]"
}

fn host_without_port(host: &str) -> &str {
    if let Some(rest) = host.strip_prefix('[') {
        if let Some((inside, _)) = rest.split_once(']') {
            let end = inside.len() + 2;
            return &host[..end];
        }
        return host;
    }
    match host.split_once(':') {
        Some((name, port)) if port.bytes().all(|byte| byte.is_ascii_digit()) => name,
        _ => host,
    }
}

pub async fn require_bearer(
    State(state): State<AppState>,
    mut req: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    if request_is_trusted_local(&req) {
        req.extensions_mut().insert(TrustedLocal);
        return Ok(next.run(req).await);
    }

    let auth = req
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;

    let token = auth
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;

    let token_hash = hash_token(token);
    let device = find_device_by_token_hash(&state.pool, &token_hash)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let Some(device) = device else {
        return Err(StatusCode::UNAUTHORIZED);
    };
    req.extensions_mut().insert(BearerDevice { id: device.id });

    Ok(next.run(req).await)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::middleware;
    use axum::routing::get;
    use axum::Router;
    use http_body_util::BodyExt;
    use media_core::DeviceKind;
    use media_db::{insert_device, DeviceRecord};
    use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
    use tower::ServiceExt;

    async fn pool() -> SqlitePool {
        let dir = tempfile::tempdir().expect("tempdir");
        let db_path = dir.path().join("media.db");
        std::mem::forget(dir);
        let options = SqliteConnectOptions::new()
            .filename(&db_path)
            .create_if_missing(true);
        let pool = SqlitePool::connect_with(options).await.expect("connect");
        sqlx::migrate!("../media-db/migrations")
            .run(&pool)
            .await
            .expect("migrate");
        pool
    }

    #[tokio::test]
    async fn lan_bearer_stores_device_id_on_the_request() {
        let pool = pool().await;
        insert_device(
            &pool,
            &DeviceRecord {
                id: "tv-1".into(),
                name: "Living room".into(),
                kind: DeviceKind::Tv,
                token_hash: hash_token("secret-token"),
                capabilities_json: None,
            },
        )
        .await
        .expect("insert device");
        let mut state = AppState::new(pool);
        state.lan_enabled = true;
        let app = Router::new()
            .route(
                "/who",
                get(|req: Request| async move {
                    req.extensions()
                        .get::<BearerDevice>()
                        .map(|device| device.id.clone())
                        .unwrap_or_default()
                }),
            )
            .route_layer(middleware::from_fn_with_state(
                state.clone(),
                require_bearer,
            ))
            .with_state(state);

        let response = app
            .oneshot(
                Request::builder()
                    .uri("/who")
                    .header(header::AUTHORIZATION, "Bearer secret-token")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        let body = response.into_body().collect().await.unwrap().to_bytes();
        assert_eq!(body.as_ref(), b"tv-1");
    }
}
