use std::convert::Infallible;
use std::time::Duration;

use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::response::sse::{Event, KeepAlive, Sse};
use media_core::DeviceEvent;
use media_db::get_device;
use tokio::sync::mpsc;
use tokio_stream::wrappers::ReceiverStream;
use tokio_stream::{Stream, StreamExt};

use crate::auth::{BearerDevice, TrustedLocal};
use crate::AppState;

/// Shorter than OkHttp's historical 10s read timeout, so a quiet stream still sends bytes.
const EVENT_STREAM_KEEP_ALIVE: Duration = Duration::from_secs(1);

pub async fn device_events(
    State(state): State<AppState>,
    Path(id): Path<String>,
    bearer: Option<Extension<BearerDevice>>,
    trusted: Option<Extension<TrustedLocal>>,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>> + Send>, StatusCode> {
    if state.lan_enabled {
        let allowed = match (&bearer, &trusted) {
            (Some(Extension(device)), _) => device.id == id,
            (None, Some(Extension(TrustedLocal))) => true,
            (None, None) => false,
        };
        if !allowed {
            return Err(StatusCode::FORBIDDEN);
        }
    }

    get_device(&state.pool, &id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;

    let rx = state.hub.connect(&id);
    Ok(Sse::new(event_stream(rx)).keep_alive(KeepAlive::new().interval(EVENT_STREAM_KEEP_ALIVE)))
}

fn event_stream(
    rx: mpsc::Receiver<DeviceEvent>,
) -> impl Stream<Item = Result<Event, Infallible>> + Send {
    ReceiverStream::new(rx).map(|event| {
        let data = serde_json::to_string(&event).unwrap_or_else(|_| "{}".to_string());
        Ok(Event::default().data(data))
    })
}
