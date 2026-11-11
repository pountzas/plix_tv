use media_server::{Bonjour, FakeBonjour, MdnsError, ServiceInfo};

#[test]
fn fake_bonjour_records_last_service() {
    let bonjour = FakeBonjour::default();
    let info = ServiceInfo {
        name: "Plix".into(),
        host: "192.168.1.5".into(),
        port: 32400,
        service_type: "_plix._tcp".into(),
    };

    bonjour.advertise(&info).expect("advertise");

    assert_eq!(bonjour.last(), Some(info));
}

#[test]
fn advertise_lan_skips_when_lan_disabled() {
    let bonjour = FakeBonjour::default();
    let info = ServiceInfo {
        name: "Plix".into(),
        host: "192.168.1.5".into(),
        port: 32400,
        service_type: "_plix._tcp".into(),
    };

    advertise_lan(&bonjour, false, &info).expect("skip");
    assert_eq!(bonjour.last(), None);

    advertise_lan(&bonjour, true, &info).expect("advertise");
    assert_eq!(bonjour.last(), Some(info));
}

fn advertise_lan(
    bonjour: &impl Bonjour,
    lan_enabled: bool,
    info: &ServiceInfo,
) -> Result<(), MdnsError> {
    media_server::advertise_lan(bonjour, lan_enabled, info)
}
