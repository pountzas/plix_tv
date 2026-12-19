use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use media_core::DeviceEvent;
use tokio::sync::mpsc;

const HUB_CHANNEL_CAPACITY: usize = 32;
pub const DEFAULT_POLL_CONNECTION_GRACE: Duration = Duration::from_secs(45);

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HubError {
    NotConnected,
}

struct DeviceSlot {
    sse: Option<mpsc::Sender<DeviceEvent>>,
    poll_queue: VecDeque<DeviceEvent>,
    last_poll: Option<Instant>,
}

impl DeviceSlot {
    fn new() -> Self {
        Self {
            sse: None,
            poll_queue: VecDeque::new(),
            last_poll: None,
        }
    }
}

#[derive(Clone)]
pub struct DeviceHub {
    devices: Arc<Mutex<HashMap<String, DeviceSlot>>>,
    poll_grace: Duration,
}

impl DeviceHub {
    #[must_use]
    pub fn new() -> Self {
        Self::with_poll_grace(DEFAULT_POLL_CONNECTION_GRACE)
    }

    #[must_use]
    pub fn with_poll_grace(poll_grace: Duration) -> Self {
        Self {
            devices: Arc::new(Mutex::new(HashMap::new())),
            poll_grace,
        }
    }

    fn clear_closed_sse(slot: &mut DeviceSlot) {
        if slot
            .sse
            .as_ref()
            .is_some_and(tokio::sync::mpsc::Sender::is_closed)
        {
            slot.sse = None;
        }
    }

    fn poll_live(&self, slot: &DeviceSlot) -> bool {
        slot.last_poll
            .is_some_and(|at| at.elapsed() < self.poll_grace)
    }

    fn slot_connected(&self, slot: &DeviceSlot) -> bool {
        slot.sse.as_ref().is_some_and(|tx| !tx.is_closed()) || self.poll_live(slot)
    }

    fn enqueue_poll(slot: &mut DeviceSlot, event: DeviceEvent) {
        while slot.poll_queue.len() >= HUB_CHANNEL_CAPACITY {
            slot.poll_queue.pop_front();
        }
        slot.poll_queue.push_back(event);
    }

    pub fn connect(&self, device_id: &str) -> mpsc::Receiver<DeviceEvent> {
        let (tx, rx) = mpsc::channel(HUB_CHANNEL_CAPACITY);
        let mut devices = crate::sync::lock_mutex(&self.devices);
        let slot = devices
            .entry(device_id.to_string())
            .or_insert_with(DeviceSlot::new);
        slot.sse = Some(tx);
        rx
    }

    pub fn record_poll(&self, device_id: &str) {
        let mut devices = crate::sync::lock_mutex(&self.devices);
        let slot = devices
            .entry(device_id.to_string())
            .or_insert_with(DeviceSlot::new);
        slot.last_poll = Some(Instant::now());
    }

    #[must_use]
    pub fn drain_poll_queue(&self, device_id: &str) -> Vec<DeviceEvent> {
        let mut devices = crate::sync::lock_mutex(&self.devices);
        devices
            .get_mut(device_id)
            .map(|slot| slot.poll_queue.drain(..).collect())
            .unwrap_or_default()
    }

    #[must_use]
    pub fn is_connected(&self, device_id: &str) -> bool {
        let mut devices = crate::sync::lock_mutex(&self.devices);
        devices.get_mut(device_id).is_some_and(|slot| {
            Self::clear_closed_sse(slot);
            self.slot_connected(slot)
        })
    }

    pub async fn send(&self, device_id: &str, event: DeviceEvent) -> Result<(), HubError> {
        let (sse_tx, poll_live) = {
            let mut devices = crate::sync::lock_mutex(&self.devices);
            let slot = devices.get_mut(device_id).ok_or(HubError::NotConnected)?;
            Self::clear_closed_sse(slot);
            if !self.slot_connected(slot) {
                return Err(HubError::NotConnected);
            }
            let poll_live = self.poll_live(slot);
            if poll_live {
                Self::enqueue_poll(slot, event.clone());
            }
            (slot.sse.clone(), poll_live)
        };

        let Some(tx) = sse_tx else {
            return if poll_live {
                Ok(())
            } else {
                Err(HubError::NotConnected)
            };
        };

        if let Ok(()) = tx.send(event).await {
            Ok(())
        } else {
            let mut devices = crate::sync::lock_mutex(&self.devices);
            let Some(slot) = devices.get_mut(device_id) else {
                return Err(HubError::NotConnected);
            };
            Self::clear_closed_sse(slot);
            if self.poll_live(slot) {
                Ok(())
            } else {
                Err(HubError::NotConnected)
            }
        }
    }
}

impl Default for DeviceHub {
    fn default() -> Self {
        Self::new()
    }
}
