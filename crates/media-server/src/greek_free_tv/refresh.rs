use std::time::Duration;

use media_core::stable_greek_free_tv_title_id;
use media_db::{
    delete_greek_free_tv_titles_for_library, delete_greek_free_tv_titles_for_library_channel,
    get_library, list_greek_free_tv_enabled_channels, list_greek_free_tv_libraries,
    upsert_greek_free_tv_title, GreekFreeTvTitleRecord, KNOWN_CHANNEL_IDS,
};
use sqlx::SqlitePool;

use crate::greek_free_tv::provider::GreekFreeTvProvider;
use crate::AppState;

/// Refreshes one Greek free TV library from the provider without touching the filesystem.
pub async fn refresh_greek_free_tv_library(
    pool: &SqlitePool,
    library_id: &str,
    provider: &(dyn GreekFreeTvProvider + Send + Sync),
) -> Result<u32, media_db::DbError> {
    let Some(library) = get_library(pool, library_id).await? else {
        return Err(media_db::DbError::LibraryNotFound(library_id.to_string()));
    };
    media_db::ensure_greek_free_tv_library(&library)?;
    let enabled = list_greek_free_tv_enabled_channels(pool, library_id).await?;
    if enabled.is_empty() {
        delete_greek_free_tv_titles_for_library(pool, library_id).await?;
        return Ok(0);
    }
    let enabled_set: std::collections::HashSet<&str> = enabled.iter().map(String::as_str).collect();
    for known in KNOWN_CHANNEL_IDS {
        if !enabled_set.contains(known) {
            delete_greek_free_tv_titles_for_library_channel(pool, library_id, known).await?;
        }
    }
    let mut upserted = 0u32;
    for channel_id in &enabled {
        let mut entries = match provider.fetch_channel_catalog(channel_id) {
            Ok(entries) => entries,
            Err(err) => {
                log::warn!("greek free TV channel {channel_id} catalog fetch failed: {err}");
                continue;
            }
        };
        for entry in &mut entries {
            if entry.channel_id.is_empty() {
                entry.channel_id.clone_from(channel_id);
            }
        }
        delete_greek_free_tv_titles_for_library_channel(pool, library_id, channel_id).await?;
        for entry in entries {
            let id = stable_greek_free_tv_title_id(
                library_id,
                &entry.channel_id,
                &entry.official_page_url,
            );
            upsert_greek_free_tv_title(
                pool,
                &GreekFreeTvTitleRecord {
                    id,
                    library_id: library_id.to_string(),
                    channel_id: entry.channel_id,
                    title: entry.title,
                    official_page_url: entry.official_page_url,
                    poster_image_id: entry.poster_image_id,
                },
            )
            .await?;
            upserted = upserted.saturating_add(1);
        }
    }
    Ok(upserted)
}

pub async fn refresh_all_greek_free_tv_libraries(
    pool: &SqlitePool,
    provider: &(dyn GreekFreeTvProvider + Send + Sync),
) {
    let Ok(library_ids) = list_greek_free_tv_libraries(pool).await else {
        return;
    };
    for library_id in library_ids {
        if let Err(err) = refresh_greek_free_tv_library(pool, &library_id, provider).await {
            log::warn!("greek free TV periodic refresh failed for {library_id}: {err}");
        }
    }
}

pub fn spawn_periodic_refresh(state: &AppState, interval: Duration) {
    if interval.is_zero() {
        return;
    }
    let provider = state.greek_free_tv_provider.clone();
    let pool = state.pool.clone();
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(interval);
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            ticker.tick().await;
            refresh_all_greek_free_tv_libraries(&pool, provider.as_ref()).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::greek_free_tv::provider::{
        ChannelCatalogEntry, GreekFreeTvProvider, GreekFreeTvProviderError,
    };
    use media_core::LibraryKind;
    use media_db::{
        insert_library, upsert_greek_free_tv_title, GreekFreeTvTitleRecord, LibraryRecord,
    };
    use uuid::Uuid;

    struct FixtureProvider;

    impl GreekFreeTvProvider for FixtureProvider {
        fn fetch_channel_catalog(
            &self,
            channel_id: &str,
        ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
            Ok(vec![ChannelCatalogEntry {
                channel_id: channel_id.to_string(),
                title: "Mega".to_string(),
                official_page_url: "https://example.test/mega".to_string(),
                poster_image_id: None,
            }])
        }
    }

    struct MultiTitleProvider;

    impl GreekFreeTvProvider for MultiTitleProvider {
        fn fetch_channel_catalog(
            &self,
            channel_id: &str,
        ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
            Ok(vec![
                ChannelCatalogEntry {
                    channel_id: channel_id.to_string(),
                    title: "Show A".to_string(),
                    official_page_url: "https://example.test/a".to_string(),
                    poster_image_id: None,
                },
                ChannelCatalogEntry {
                    channel_id: channel_id.to_string(),
                    title: "Show B".to_string(),
                    official_page_url: "https://example.test/b".to_string(),
                    poster_image_id: None,
                },
            ])
        }
    }

    struct FailMegaProvider;

    impl GreekFreeTvProvider for FailMegaProvider {
        fn fetch_channel_catalog(
            &self,
            channel_id: &str,
        ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
            if channel_id == "mega" {
                Err(GreekFreeTvProviderError::NotImplemented("mega".into()))
            } else {
                Ok(vec![ChannelCatalogEntry {
                    channel_id: channel_id.to_string(),
                    title: "Other".to_string(),
                    official_page_url: "https://example.test/other".to_string(),
                    poster_image_id: None,
                }])
            }
        }
    }

    async fn migrated_pool() -> sqlx::SqlitePool {
        let dir = tempfile::tempdir().expect("tempdir");
        let db_path = dir.path().join("media.db");
        std::mem::forget(dir);
        let options = sqlx::sqlite::SqliteConnectOptions::new()
            .filename(&db_path)
            .create_if_missing(true);
        let pool = sqlx::SqlitePool::connect_with(options)
            .await
            .expect("connect");
        sqlx::migrate!("../media-db/migrations")
            .run(&pool)
            .await
            .expect("migrate");
        pool
    }

    #[tokio::test]
    async fn refresh_upserts_fixture_entries_per_enabled_channel() {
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
        media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["mega"])
            .await
            .expect("channels");

        let upserted = refresh_greek_free_tv_library(&pool, &library_id, &FixtureProvider)
            .await
            .expect("refresh");
        assert_eq!(upserted, 1);
        let titles = media_db::list_greek_free_tv_titles(&pool)
            .await
            .expect("list");
        assert_eq!(titles.len(), 1);
        assert_eq!(titles[0].official_page_url, "https://example.test/mega");
    }

    #[tokio::test]
    async fn refresh_stores_multiple_titles_per_channel() {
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
        media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["mega"])
            .await
            .expect("channels");

        let upserted = refresh_greek_free_tv_library(&pool, &library_id, &MultiTitleProvider)
            .await
            .expect("refresh");
        assert_eq!(upserted, 2);
        let titles = media_db::list_greek_free_tv_titles(&pool)
            .await
            .expect("list");
        assert_eq!(titles.len(), 2);
    }

    #[tokio::test]
    async fn refresh_with_no_enabled_channels_clears_stale_titles() {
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
        upsert_greek_free_tv_title(
            &pool,
            &GreekFreeTvTitleRecord {
                id: "stale".to_string(),
                library_id: library_id.clone(),
                channel_id: "mega".to_string(),
                title: "Stale".to_string(),
                official_page_url: "https://example.test/stale".to_string(),
                poster_image_id: None,
            },
        )
        .await
        .expect("stale title");

        let upserted = refresh_greek_free_tv_library(&pool, &library_id, &FixtureProvider)
            .await
            .expect("refresh");
        assert_eq!(upserted, 0);
        let titles = media_db::list_greek_free_tv_titles(&pool)
            .await
            .expect("list");
        assert_eq!(titles, [] as [GreekFreeTvTitleRecord; 0]);
    }

    #[tokio::test]
    async fn refresh_skips_failing_channel_without_aborting() {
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
        upsert_greek_free_tv_title(
            &pool,
            &GreekFreeTvTitleRecord {
                id: stable_greek_free_tv_title_id(
                    &library_id,
                    "mega",
                    "https://example.test/mega-stale",
                ),
                library_id: library_id.clone(),
                channel_id: "mega".to_string(),
                title: "Mega Stale".to_string(),
                official_page_url: "https://example.test/mega-stale".to_string(),
                poster_image_id: None,
            },
        )
        .await
        .expect("seed mega");
        upsert_greek_free_tv_title(
            &pool,
            &GreekFreeTvTitleRecord {
                id: stable_greek_free_tv_title_id(&library_id, "open", "https://example.test/keep"),
                library_id: library_id.clone(),
                channel_id: "open".to_string(),
                title: "Keep".to_string(),
                official_page_url: "https://example.test/keep".to_string(),
                poster_image_id: None,
            },
        )
        .await
        .expect("seed open");

        let upserted = refresh_greek_free_tv_library(&pool, &library_id, &FailMegaProvider)
            .await
            .expect("refresh continues when one channel errors");
        assert_eq!(upserted, 1);
        let titles = media_db::list_greek_free_tv_titles(&pool)
            .await
            .expect("list");
        assert_eq!(titles.len(), 2);
        let mega = titles
            .iter()
            .find(|row| row.channel_id == "mega")
            .expect("mega cache preserved");
        assert_eq!(mega.title, "Mega Stale");
        assert_eq!(mega.official_page_url, "https://example.test/mega-stale");
        let open = titles
            .iter()
            .find(|row| row.channel_id == "open")
            .expect("open refreshed");
        assert_eq!(open.official_page_url, "https://example.test/other");
    }

    #[tokio::test]
    async fn refresh_all_survives_failing_library_refresh() {
        let pool = migrated_pool().await;
        let good_id = Uuid::new_v4().to_string();
        let bad_id = Uuid::new_v4().to_string();
        for (id, channels) in [(&good_id, ["open"]), (&bad_id, ["mega"])] {
            insert_library(
                &pool,
                &LibraryRecord {
                    id: id.clone(),
                    name: id.clone(),
                    kind: LibraryKind::GreekFreeTv,
                    path: String::new(),
                    hidden: false,
                },
            )
            .await
            .expect("insert");
            media_db::replace_greek_free_tv_enabled_channels(&pool, id, channels)
                .await
                .expect("channels");
        }
        refresh_all_greek_free_tv_libraries(&pool, &FailMegaProvider).await;
        let titles = media_db::list_greek_free_tv_titles(&pool)
            .await
            .expect("list");
        assert_eq!(titles.len(), 1);
        assert_eq!(titles[0].library_id, good_id);
    }

    #[tokio::test]
    async fn spawn_periodic_refresh_zero_interval_does_not_panic() {
        let pool = migrated_pool().await;
        let state = AppState::new(pool);
        spawn_periodic_refresh(&state, Duration::ZERO);
    }
}
