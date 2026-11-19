use std::sync::{Arc, Mutex};

use tokio::sync::Notify;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ServiceInfo {
    pub name: String,
    pub host: String,
    pub port: u16,
    pub service_type: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MdnsError(pub String);

pub trait Bonjour {
    fn advertise(&self, info: &ServiceInfo) -> Result<(), MdnsError>;

    fn note_skipped(&self) {}
}

#[derive(Default)]
struct FakeState {
    last: Option<ServiceInfo>,
    settled: bool,
}

#[derive(Clone, Default)]
pub struct FakeBonjour {
    state: Arc<Mutex<FakeState>>,
    notify: Arc<Notify>,
}

impl FakeBonjour {
    pub fn last(&self) -> Option<ServiceInfo> {
        self.state.lock().expect("bonjour lock").last.clone()
    }

    pub async fn wait_settled(&self) {
        loop {
            let notified = self.notify.notified();
            if self.state.lock().expect("bonjour lock").settled {
                return;
            }
            notified.await;
        }
    }

    fn settle(&self, last: Option<ServiceInfo>) {
        let mut guard = self.state.lock().expect("bonjour lock");
        guard.last = last;
        guard.settled = true;
        self.notify.notify_waiters();
    }
}

impl Bonjour for FakeBonjour {
    fn advertise(&self, info: &ServiceInfo) -> Result<(), MdnsError> {
        self.settle(Some(info.clone()));
        Ok(())
    }

    fn note_skipped(&self) {
        self.settle(None);
    }
}

pub struct MdnsAdvertiser {
    daemon: mdns_sd::ServiceDaemon,
}

impl MdnsAdvertiser {
    pub fn start() -> Result<Self, MdnsError> {
        let daemon = mdns_sd::ServiceDaemon::new()
            .map_err(|err| MdnsError(err.to_string()))?;
        Ok(Self { daemon })
    }
}

/// Sanitized mDNS host record for the service (distinct from the display instance name).
pub(crate) fn mdns_host_name(display_name: &str) -> String {
    let label: String = display_name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' {
                c
            } else {
                '-'
            }
        })
        .collect();
    format!("plix-{}.local.", label.to_ascii_lowercase())
}

impl Bonjour for MdnsAdvertiser {
    fn advertise(&self, info: &ServiceInfo) -> Result<(), MdnsError> {
        let ty = if info.service_type.ends_with('.') {
            info.service_type.clone()
        } else {
            format!("{}.local.", info.service_type)
        };
        let host_name = mdns_host_name(&info.name);
        let service = mdns_sd::ServiceInfo::new(
            &ty,
            &info.name,
            &host_name,
            &info.host,
            info.port,
            None,
        )
        .map_err(|err| MdnsError(err.to_string()))?;
        self.daemon
            .register(service)
            .map_err(|err| MdnsError(err.to_string()))?;
        Ok(())
    }
}

pub fn advertise_lan(
    bonjour: &impl Bonjour,
    lan_enabled: bool,
    info: &ServiceInfo,
) -> Result<(), MdnsError> {
    if !lan_enabled {
        bonjour.note_skipped();
        return Ok(());
    }
    bonjour.advertise(info)
}

#[cfg(test)]
mod tests {
    use super::mdns_host_name;

    #[test]
    fn mdns_host_name_sanitizes_display_name() {
        assert_eq!(
            mdns_host_name("NIKOS_PC.lan"),
            "plix-nikos-pc-lan.local."
        );
    }
}
