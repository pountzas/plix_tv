use std::convert::Infallible;
use std::time::{Duration, Instant};

use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::Json;
use media_core::DeviceEvent;
use media_db::get_device;
use serde::Serialize;
use tokio::sync::mpsc;
use tokio_stream::wrappers::ReceiverStream;
use tokio_stream::{Stream, StreamExt};

use crate::auth::{BearerDevice, TrustedLocal};
use crate::AppState;

const POLL_WAIT_SLICE: Duration = Duration::from_millis(50);

/// Shorter than `OkHttp`'s historical 10s read timeout, so a quiet stream still sends bytes.
const EVENT_STREAM_KEEP_ALIVE: Duration = Duration::from_secs(1);

fn authorize_device_events(
    lan_enabled: bool,
    device_id: &str,
    bearer: Option<&Extension<BearerDevice>>,
    trusted: Option<&Extension<TrustedLocal>>,
) -> Result<(), StatusCode> {
    if lan_enabled {
        let allowed = match (bearer, trusted) {
            (Some(Extension(device)), _) => device.id == device_id,
            (None, Some(Extension(TrustedLocal))) => true,
            (None, None) => false,
        };
        if !allowed {
            return Err(StatusCode::FORBIDDEN);
        }
    }
    Ok(())
}

pub async fn device_events(
    State(state): State<AppState>,
    Path(id): Path<String>,
    bearer: Option<Extension<BearerDevice>>,
    trusted: Option<Extension<TrustedLocal>>,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>> + Send>, StatusCode> {
    authorize_device_events(state.lan_enabled, &id, bearer.as_ref(), trusted.as_ref())?;

    get_device(&state.pool, &id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;

    let rx = state.hub.connect(&id);
    Ok(Sse::new(event_stream(rx)).keep_alive(KeepAlive::new().interval(EVENT_STREAM_KEEP_ALIVE)))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceEventsPollResponse {
    pub events: Vec<DeviceEvent>,
}

pub async fn device_events_poll(
    State(state): State<AppState>,
    Path(id): Path<String>,
    bearer: Option<Extension<BearerDevice>>,
    trusted: Option<Extension<TrustedLocal>>,
) -> Result<Json<DeviceEventsPollResponse>, StatusCode> {
    authorize_device_events(state.lan_enabled, &id, bearer.as_ref(), trusted.as_ref())?;

    get_device(&state.pool, &id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;

    state.hub.record_poll(&id);
    let deadline = Instant::now() + state.event_poll_wait_max;
    loop {
        let events = state.hub.drain_poll_queue(&id);
        if !events.is_empty() {
            return Ok(Json(DeviceEventsPollResponse { events }));
        }
        if Instant::now() >= deadline {
            return Ok(Json(DeviceEventsPollResponse { events: vec![] }));
        }
        tokio::time::sleep(POLL_WAIT_SLICE).await;
        state.hub.record_poll(&id);
    }
}

fn event_stream(
    rx: mpsc::Receiver<DeviceEvent>,
) -> impl Stream<Item = Result<Event, Infallible>> + Send {
    ReceiverStream::new(rx).map(|event| {
        let data = serde_json::to_string(&event).unwrap_or_else(|_| "{}".to_string());
        Ok(Event::default().data(data))
    })
}
