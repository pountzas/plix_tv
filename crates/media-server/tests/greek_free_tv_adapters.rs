#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::panic,
    clippy::items_after_statements
)]

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

use media_core::{stable_greek_free_tv_title_id, LibraryKind};
use media_db::{insert_library, LibraryRecord};
use media_server::greek_free_tv::refresh_greek_free_tv_library;
use media_server::greek_free_tv::{
    CompositeGreekFreeTvProvider, DeferredErtflixCatalogSource, ErtflixCatalogSource,
    FixtureGreekFreeTvSource, GreekFreeTvSource, MapGreekFreeTvHtmlFetcher,
};

fn deferred_ertflix_catalog_source() -> Arc<dyn ErtflixCatalogSource> {
    Arc::new(DeferredErtflixCatalogSource)
}
use media_server::PosterCache;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use uuid::Uuid;

fn fixture_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/greek_free_tv")
}

fn unused_html_fetcher() -> Arc<MapGreekFreeTvHtmlFetcher> {
    Arc::new(MapGreekFreeTvHtmlFetcher::new(HashMap::new()))
}

fn fixture_source() -> Arc<dyn GreekFreeTvSource> {
    let dir = fixture_dir();
    Arc::new(
        FixtureGreekFreeTvSource::new()
            .map_exact(
                "https://www.megatv.com/wp-json/wp/v2/tvshows?per_page=100",
                dir.join("mega_tvshows.json"),
            )
            .map_exact(
                "https://www.megatv.com/wp-json/wp/v2/etvshows?per_page=100",
                dir.join("mega_etvshows.json"),
            )
            .map_exact(
                "https://www.megatv.com/wp-json/wp/v2/gtvshows?per_page=100",
                dir.join("mega_empty.json"),
            )
            .map_exact(
                "https://www.megatv.com/wp-json/wp/v2/ekpompes?per_page=100",
                dir.join("mega_empty.json"),
            )
            .map_exact(
                "https://www.megatv.com/wp-json/wp/v2/tvmovies?per_page=100",
                dir.join("mega_empty.json"),
            )
            .map_exact("https://www.tvopen.gr/webtv/", dir.join("open_webtv.html"))
            .map_exact(
                "https://www.alphatv.gr/shows/",
                dir.join("alpha_series.html"),
            )
            .map_exact(
                "https://cdn.example.test/mega/family-farm.jpg",
                dir.join("../tiny.bin"),
            ),
    )
}

async fn migrated_pool() -> SqlitePool {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);
    let options = SqliteConnectOptions::new()
        .filename(&db_path)
        .create_if_missing(true);
    let pool = SqlitePool::connect_with(options).await.expect("connect");
    sqlx::migrate!("../media-db/migrations")
        .run(&pool)
        .await
        .expect("migrate");
    pool
}

#[tokio::test]
async fn fixture_refresh_upserts_mega_open_and_alpha() {
    let pool = migrated_pool().await;
    let library_id = Uuid::new_v4().to_string();
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "GR".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["mega", "open", "alpha"])
        .await
        .expect("channels");

    let poster_source = fixture_source();
    let provider = CompositeGreekFreeTvProvider::new(
        poster_source.clone(),
        unused_html_fetcher(),
        deferred_ertflix_catalog_source(),
    );
    let posters = PosterCache::new();
    let upserted = refresh_greek_free_tv_library(
        &pool,
        &library_id,
        &provider,
        Some(&posters),
        Some(&poster_source),
    )
    .await
    .expect("refresh");
    assert!(
        upserted >= 5,
        "expected multiple fixture titles, got {upserted}"
    );

    let titles = media_db::list_greek_free_tv_titles(&pool)
        .await
        .expect("list");
    assert!(titles.iter().any(|row| row.channel_id == "mega"));
    assert!(titles.iter().any(|row| row.channel_id == "open"));
    assert!(titles.iter().any(|row| row.channel_id == "alpha"));
    assert!(titles
        .iter()
        .any(|row| row.official_page_url.contains("megatv.com/watch/")));
}

#[tokio::test]
async fn fixture_refresh_drops_titles_when_channel_is_disabled() {
    let pool = migrated_pool().await;
    let library_id = Uuid::new_v4().to_string();
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "GR".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["mega", "open"])
        .await
        .expect("channels");

    let poster_source = fixture_source();
    let provider = CompositeGreekFreeTvProvider::new(
        poster_source.clone(),
        unused_html_fetcher(),
        deferred_ertflix_catalog_source(),
    );
    refresh_greek_free_tv_library(&pool, &library_id, &provider, None, None)
        .await
        .expect("first refresh");
    let before = media_db::list_greek_free_tv_titles(&pool)
        .await
        .expect("list");
    assert!(before.iter().any(|row| row.channel_id == "mega"));

    media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["open"])
        .await
        .expect("narrow channels");
    refresh_greek_free_tv_library(&pool, &library_id, &provider, None, None)
        .await
        .expect("second refresh");
    let after = media_db::list_greek_free_tv_titles(&pool)
        .await
        .expect("list");
    assert!(after.iter().all(|row| row.channel_id == "open"));
    assert!(!after.iter().any(|row| row.channel_id == "mega"));
}

#[tokio::test]
async fn fixture_refresh_skips_disabled_channels() {
    let pool = migrated_pool().await;
    let library_id = Uuid::new_v4().to_string();
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Open only".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["open"])
        .await
        .expect("channels");

    let poster_source = fixture_source();
    let provider = CompositeGreekFreeTvProvider::new(
        poster_source.clone(),
        unused_html_fetcher(),
        deferred_ertflix_catalog_source(),
    );
    refresh_greek_free_tv_library(&pool, &library_id, &provider, None, None)
        .await
        .expect("refresh");
    let titles = media_db::list_greek_free_tv_titles(&pool)
        .await
        .expect("list");
    assert!(titles.iter().all(|row| row.channel_id == "open"));
}

#[tokio::test]
async fn fixture_second_refresh_replaces_removed_titles() {
    let pool = migrated_pool().await;
    let library_id = Uuid::new_v4().to_string();
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "GR".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["open"])
        .await
        .expect("channels");

    let custom_source: Arc<dyn GreekFreeTvSource> =
        Arc::new(FixtureGreekFreeTvSource::new().map_exact(
            "https://www.tvopen.gr/webtv/",
            fixture_dir().join("open_webtv.html"),
        ));
    let provider = CompositeGreekFreeTvProvider::new(
        custom_source.clone(),
        unused_html_fetcher(),
        deferred_ertflix_catalog_source(),
    );
    refresh_greek_free_tv_library(&pool, &library_id, &provider, None, None)
        .await
        .expect("first refresh");
    let stale_id =
        stable_greek_free_tv_title_id(&library_id, "open", "https://example.test/stale-open");
    media_db::upsert_greek_free_tv_title(
        &pool,
        &media_db::GreekFreeTvTitleRecord {
            id: stale_id,
            library_id: library_id.clone(),
            channel_id: "open".to_string(),
            title: "Stale".to_string(),
            official_page_url: "https://example.test/stale-open".to_string(),
            poster_image_id: None,
        },
    )
    .await
    .expect("stale");
    refresh_greek_free_tv_library(&pool, &library_id, &provider, None, None)
        .await
        .expect("second refresh");
    let titles = media_db::list_greek_free_tv_titles(&pool)
        .await
        .expect("list");
    assert!(!titles
        .iter()
        .any(|row| row.official_page_url == "https://example.test/stale-open"));
}

#[tokio::test]
async fn fixture_refresh_caches_mega_poster_bytes() {
    let pool = migrated_pool().await;
    let library_id = Uuid::new_v4().to_string();
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Mega posters".to_string(),
            kind: LibraryKind::GreekFreeTv,
            path: String::new(),
            hidden: false,
        },
    )
    .await
    .expect("insert");
    media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["mega"])
        .await
        .expect("channels");

    let poster_source = fixture_source();
    let provider = CompositeGreekFreeTvProvider::new(
        poster_source.clone(),
        unused_html_fetcher(),
        deferred_ertflix_catalog_source(),
    );
    let posters = PosterCache::new();
    refresh_greek_free_tv_library(
        &pool,
        &library_id,
        &provider,
        Some(&posters),
        Some(&poster_source),
    )
    .await
    .expect("refresh");
    let titles = media_db::list_greek_free_tv_titles(&pool)
        .await
        .expect("list");
    let family_farm = titles
        .iter()
        .find(|row| row.title == "Family Farm")
        .expect("family farm row");
    let poster_id = family_farm.poster_image_id.as_deref().expect("poster id");
    assert!(posters.contains(poster_id));
}
