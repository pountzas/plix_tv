#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use media_core::{FakeMetadataProvider, MetadataMatch, MetadataProvider};

#[test]
fn fake_provider_finds_heat() {
    let provider = FakeMetadataProvider {
        title: "Heat".into(),
        poster_url: "http://example/heat.jpg".into(),
    };

    let found = provider.find_movie("Heat", Some(1995)).expect("lookup");
    assert_eq!(
        found,
        Some(MetadataMatch {
            title: "Heat".into(),
            year: Some(1995),
            poster_bytes_url: "http://example/heat.jpg".into(),
        }),
    );

    let missed = provider.find_movie("Other", Some(1995)).expect("miss");
    assert_eq!(missed, None);
}
