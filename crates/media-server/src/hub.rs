use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use media_core::DeviceEvent;
use tokio::sync::mpsc;

const HUB_CHANNEL_CAPACITY: usize = 32;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HubError {
    NotConnected,
}

#[derive(Clone)]
pub struct DeviceHub {
    devices: Arc<Mutex<HashMap<String, mpsc::Sender<DeviceEvent>>>>,
}

impl DeviceHub {
    pub fn new() -> Self {
        Self {
            devices: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn connect(&self, device_id: &str) -> mpsc::Receiver<DeviceEvent> {
        let (tx, rx) = mpsc::channel(HUB_CHANNEL_CAPACITY);
        self.devices
            .lock()
            .expect("device hub lock")
            .insert(device_id.to_string(), tx);
        rx
    }

    pub fn is_connected(&self, device_id: &str) -> bool {
        self.devices
            .lock()
            .expect("device hub lock")
            .get(device_id)
            .is_some_and(|tx| !tx.is_closed())
    }

    pub async fn send(&self, device_id: &str, event: DeviceEvent) -> Result<(), HubError> {
        let tx = self
            .devices
            .lock()
            .expect("device hub lock")
            .get(device_id)
            .cloned()
            .ok_or(HubError::NotConnected)?;
        tx.send(event).await.map_err(|_| HubError::NotConnected)
    }
}

impl Default for DeviceHub {
    fn default() -> Self {
        Self::new()
    }
}
