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
    pub fn new() -> Self {
        Self::with_poll_grace(DEFAULT_POLL_CONNECTION_GRACE)
    }

    pub fn with_poll_grace(poll_grace: Duration) -> Self {
        Self {
            devices: Arc::new(Mutex::new(HashMap::new())),
            poll_grace,
        }
    }

    fn slot_connected(&self, slot: &DeviceSlot) -> bool {
        slot.sse.as_ref().is_some_and(|tx| !tx.is_closed())
            || slot
                .last_poll
                .is_some_and(|at| at.elapsed() < self.poll_grace)
    }

    pub fn connect(&self, device_id: &str) -> mpsc::Receiver<DeviceEvent> {
        let (tx, rx) = mpsc::channel(HUB_CHANNEL_CAPACITY);
        let mut devices = self.devices.lock().expect("device hub lock");
        let slot = devices
            .entry(device_id.to_string())
            .or_insert_with(DeviceSlot::new);
        slot.sse = Some(tx);
        rx
    }

    pub fn record_poll(&self, device_id: &str) {
        let mut devices = self.devices.lock().expect("device hub lock");
        let slot = devices
            .entry(device_id.to_string())
            .or_insert_with(DeviceSlot::new);
        slot.last_poll = Some(Instant::now());
    }

    pub fn drain_poll_queue(&self, device_id: &str) -> Vec<DeviceEvent> {
        let mut devices = self.devices.lock().expect("device hub lock");
        devices
            .get_mut(device_id)
            .map(|slot| slot.poll_queue.drain(..).collect())
            .unwrap_or_default()
    }

    pub fn is_connected(&self, device_id: &str) -> bool {
        let devices = self.devices.lock().expect("device hub lock");
        devices
            .get(device_id)
            .is_some_and(|slot| self.slot_connected(slot))
    }

    pub async fn send(&self, device_id: &str, event: DeviceEvent) -> Result<(), HubError> {
        let tx = {
            let mut devices = self.devices.lock().expect("device hub lock");
            let slot = devices
                .get_mut(device_id)
                .ok_or(HubError::NotConnected)?;
            if !self.slot_connected(slot) {
                return Err(HubError::NotConnected);
            }
            slot.poll_queue.push_back(event.clone());
            slot.sse.clone()
        };
        if let Some(tx) = tx {
            tx.send(event).await.map_err(|_| HubError::NotConnected)?;
        }
        Ok(())
    }
}

impl Default for DeviceHub {
    fn default() -> Self {
        Self::new()
    }
}