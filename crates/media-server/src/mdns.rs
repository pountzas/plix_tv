use std::sync::Mutex;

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
}

#[derive(Default)]
pub struct FakeBonjour {
    last: Mutex<Option<ServiceInfo>>,
}

impl FakeBonjour {
    pub fn last(&self) -> Option<ServiceInfo> {
        self.last.lock().expect("bonjour lock").clone()
    }
}

impl Bonjour for FakeBonjour {
    fn advertise(&self, info: &ServiceInfo) -> Result<(), MdnsError> {
        *self.last.lock().expect("bonjour lock") = Some(info.clone());
        Ok(())
    }
}

pub fn advertise_lan(
    bonjour: &impl Bonjour,
    lan_enabled: bool,
    info: &ServiceInfo,
) -> Result<(), MdnsError> {
    if !lan_enabled {
        return Ok(());
    }
    bonjour.advertise(info)
}
