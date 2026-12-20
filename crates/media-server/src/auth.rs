use std::net::SocketAddr;

use axum::extract::{ConnectInfo, Extension, Request, State};
use axum::http::{header, StatusCode};
use axum::middleware::Next;
use axum::response::Response;
use media_db::{find_device_by_token_hash, set_device_last_seen_at};

use crate::media_ticket::{access_ticket_from_uri, TicketAuthError};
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
    bearer: Option<&Extension<BearerDevice>>,
    trusted: Option<&Extension<TrustedLocal>>,
    device_id: &str,
) -> Result<(), StatusCode> {
    match (bearer, trusted) {
        (_, Some(Extension(TrustedLocal))) => Ok(()),
        (Some(Extension(device)), None) if device.id == device_id => Ok(()),
        _ => Err(StatusCode::FORBIDDEN),
    }
}

const TRUSTED_DESKTOP_ORIGINS_ALWAYS: &[&str] = &[
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
];

/// Vite dev server; trusted for loopback CORS only in debug builds.
pub const VITE_DEV_ORIGIN: &str = "http://localhost:5173";

#[must_use]
pub fn trusted_desktop_origins() -> Vec<&'static str> {
    let mut origins: Vec<&'static str> = TRUSTED_DESKTOP_ORIGINS_ALWAYS.to_vec();
    if cfg!(debug_assertions) {
        origins.push(VITE_DEV_ORIGIN);
    }
    origins
}

fn origin_allowed_for_loopback(origin: &str) -> bool {
    trusted_desktop_origins().contains(&origin)
}

#[must_use]
pub fn trusted_desktop_origin_header_values() -> Vec<axum::http::HeaderValue> {
    trusted_desktop_origins()
        .iter()
        .filter_map(|origin| axum::http::HeaderValue::from_str(origin).ok())
        .collect()
}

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
        Some(origin) => origin_allowed_for_loopback(origin),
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

const LAST_SEEN_THROTTLE_SECS: u64 = 60;

fn now_unix_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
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

    let token = bearer_token_from_request(&req).ok_or(StatusCode::UNAUTHORIZED)?;

    authenticate_bearer_token(state, req, next, &token).await
}

pub fn bearer_token_from_request(req: &Request) -> Option<String> {
    let auth = req
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())?;
    auth.strip_prefix("Bearer ").map(str::to_string)
}

pub async fn require_bearer_or_media_ticket(
    State(state): State<AppState>,
    mut req: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    if request_is_trusted_local(&req) {
        req.extensions_mut().insert(TrustedLocal);
        return Ok(next.run(req).await);
    }

    if let Some(token) = bearer_token_from_request(&req) {
        return authenticate_bearer_token(state, req, next, &token).await;
    }

    if let Some(ticket) = access_ticket_from_uri(req.uri()) {
        let device_id = state
            .media_tickets
            .authenticate_ticket(&state.pool, &ticket)
            .await
            .map_err(|err| match err {
                TicketAuthError::Invalid | TicketAuthError::DeviceTokenInQuery => {
                    StatusCode::UNAUTHORIZED
                }
                TicketAuthError::DbError => StatusCode::INTERNAL_SERVER_ERROR,
            })?;
        req.extensions_mut().insert(BearerDevice { id: device_id });
        return Ok(next.run(req).await);
    }

    Err(StatusCode::UNAUTHORIZED)
}

async fn authenticate_bearer_token(
    state: AppState,
    mut req: Request,
    next: Next,
    token: &str,
) -> Result<Response, StatusCode> {
    let token_hash = hash_token(token);
    let device = find_device_by_token_hash(&state.pool, &token_hash)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let Some(device) = device else {
        return Err(StatusCode::UNAUTHORIZED);
    };

    let device_id = device.id.clone();
    let now_ms = now_unix_ms();
    let now_secs = u64::try_from(now_ms / 1000).unwrap_or(u64::MAX);
    let should_write = match state.device_last_seen_throttle.lock() {
        Ok(mut cache) => {
            let due = match cache.get(&device_id) {
                Some(&last_write) => now_secs.saturating_sub(last_write) >= LAST_SEEN_THROTTLE_SECS,
                None => true,
            };
            if due {
                cache.insert(device_id.clone(), now_secs);
            }
            due
        }
        Err(_) => false,
    };
    if should_write {
        if let Err(err) = set_device_last_seen_at(&state.pool, &device_id, now_ms).await {
            log::warn!("failed to update last_seen_at for device {device_id}: {err}");
            if let Ok(mut cache) = state.device_last_seen_throttle.lock() {
                cache.remove(&device_id);
            }
        }
    }

    req.extensions_mut().insert(BearerDevice { id: device_id });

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
                last_seen_at: None,
                is_admin: false,
                max_pegi: None,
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
                        .map_or_else(String::new, |device| device.id.clone())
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

    // CI runs `cargo test --workspace` in debug only (job `test` in `.github/workflows/ci.yml`).
    // The release side of `cfg!(debug_assertions)` below is an accepted gap; no `cargo test --release` step is added.
    #[test]
    fn vite_dev_origin_only_in_debug_builds() {
        let origins = trusted_desktop_origins();
        let has_vite = origins.contains(&VITE_DEV_ORIGIN);
        assert_eq!(has_vite, cfg!(debug_assertions));
    }
}
