use std::cell::Cell;

use media_core::{
    FakeMetadataProvider, MetadataError, MetadataMatch, MetadataProvider, TmdbMetadataProvider,
};

const HEAT_SEARCH_JSON: &str = r#"{
  "results": [
    {
      "title": "Heat",
      "release_date": "1995-12-15",
      "poster_path": "/heat.jpg"
    }
  ]
}"#;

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

#[test]
fn tmdb_finds_heat_from_search_json() {
    let calls = Cell::new(0);
    let provider = TmdbMetadataProvider::new("test-key", |url: &str| {
        calls.set(calls.get() + 1);
        assert!(url.contains("query=Heat"));
        assert!(url.contains("year=1995"));
        assert!(url.contains("api_key=test-key"));
        Ok(HEAT_SEARCH_JSON.as_bytes().to_vec())
    });

    let found = provider.find_movie("Heat", Some(1995)).expect("lookup");
    assert_eq!(calls.get(), 1);
    assert_eq!(
        found,
        Some(MetadataMatch {
            title: "Heat".into(),
            year: Some(1995),
            poster_bytes_url: "https://image.tmdb.org/t/p/w342/heat.jpg".into(),
        }),
    );
}

#[test]
fn tmdb_missing_api_key_errors_without_http() {
    let calls = Cell::new(0);
    let provider = TmdbMetadataProvider::new("", |_url: &str| {
        calls.set(calls.get() + 1);
        Ok(HEAT_SEARCH_JSON.as_bytes().to_vec())
    });

    let err = provider
        .find_movie("Heat", Some(1995))
        .expect_err("missing key");
    assert!(matches!(err, MetadataError::LookupFailed(_)));
    assert_eq!(calls.get(), 0);
}

#[test]
fn tmdb_empty_results_are_none() {
    let provider = TmdbMetadataProvider::new("test-key", |_url: &str| {
        Ok(br#"{"results":[]}"#.to_vec())
    });

    let found = provider.find_movie("Heat", Some(1995)).expect("lookup");
    assert_eq!(found, None);
}
