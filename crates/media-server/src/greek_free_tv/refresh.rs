use std::sync::Arc;
use std::time::Duration;

use media_core::stable_greek_free_tv_title_id;
use media_db::{
    delete_greek_free_tv_titles_for_library, delete_greek_free_tv_titles_for_library_channel_tx,
    delete_greek_free_tv_titles_for_library_channels_not_in, get_library,
    list_greek_free_tv_enabled_channels, list_greek_free_tv_libraries,
    upsert_greek_free_tv_title_tx, GreekFreeTvTitleRecord,
};
use sqlx::SqlitePool;

use crate::greek_free_tv::composite::default_greek_free_tv_provider;
use crate::greek_free_tv::provider::{ChannelCatalogEntry, GreekFreeTvProvider};
use crate::greek_free_tv::source::GreekFreeTvSource;
use crate::poster_cache::PosterCache;
use crate::AppState;

async fn cache_poster(
    posters: Option<&PosterCache>,
    source: &Arc<dyn GreekFreeTvSource>,
    poster_image_id: &str,
    poster_source_url: &str,
) -> Option<String> {
    let posters = posters?;
    if posters.contains(poster_image_id) {
        return Some(poster_image_id.to_string());
    }
    let bytes = source.fetch(poster_source_url).await.ok()?;
    if bytes.is_empty() {
        return None;
    }
    posters.insert(poster_image_id, bytes);
    Some(poster_image_id.to_string())
}

async fn upsert_channel_catalog(
    pool: &SqlitePool,
    library_id: &str,
    channel_id: &str,
    entries: &[ChannelCatalogEntry],
    posters: Option<&PosterCache>,
    poster_source: Option<&Arc<dyn GreekFreeTvSource>>,
) -> Result<u32, media_db::DbError> {
    let mut prepared = Vec::with_capacity(entries.len());
    for entry in entries {
        let stable_id =
            stable_greek_free_tv_title_id(library_id, channel_id, &entry.official_page_url);
        let poster_image_id = match (&entry.poster_source_url, posters, poster_source) {
            (Some(url), Some(cache), Some(source)) => {
                cache_poster(Some(cache), source, &stable_id, url).await
            }
            _ => entry.poster_image_id.clone(),
        };
        prepared.push(GreekFreeTvTitleRecord {
            id: stable_id,
            library_id: library_id.to_string(),
            channel_id: channel_id.to_string(),
            title: entry.title.clone(),
            official_page_url: entry.official_page_url.clone(),
            poster_image_id,
        });
    }

    let mut tx = pool.begin().await?;
    delete_greek_free_tv_titles_for_library_channel_tx(&mut tx, library_id, channel_id).await?;
    for record in &prepared {
        upsert_greek_free_tv_title_tx(&mut tx, record).await?;
    }
    tx.commit().await?;
    Ok(u32::try_from(prepared.len()).unwrap_or(u32::MAX))
}

/// Refreshes one Greek free TV library from the provider without touching the filesystem.
pub async fn refresh_greek_free_tv_library(
    pool: &SqlitePool,
    library_id: &str,
    provider: &(dyn GreekFreeTvProvider + Send + Sync),
    posters: Option<&PosterCache>,
    poster_source: Option<&Arc<dyn GreekFreeTvSource>>,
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
    let mut total_upserted = 0u32;
    for channel_id in &enabled {
        match provider.fetch_channel_catalog(channel_id).await {
            Ok(mut entries) => {
                for entry in &mut entries {
                    if entry.channel_id.is_empty() {
                        entry.channel_id.clone_from(channel_id);
                    }
                }
                let upserted = upsert_channel_catalog(
                    pool,
                    library_id,
                    channel_id,
                    &entries,
                    posters,
                    poster_source,
                )
                .await?;
                total_upserted = total_upserted.saturating_add(upserted);
            }
            Err(err) => {
                log::warn!(
                    "greek free TV refresh skipped channel {channel_id} for library {library_id}: {err}"
                );
            }
        }
    }
    delete_greek_free_tv_titles_for_library_channels_not_in(pool, library_id, &enabled).await?;
    Ok(total_upserted)
}

pub async fn refresh_all_greek_free_tv_libraries(
    pool: &SqlitePool,
    provider: &(dyn GreekFreeTvProvider + Send + Sync),
    posters: Option<&PosterCache>,
    poster_source: Option<&Arc<dyn GreekFreeTvSource>>,
) {
    let Ok(library_ids) = list_greek_free_tv_libraries(pool).await else {
        return;
    };
    for library_id in library_ids {
        if let Err(err) =
            refresh_greek_free_tv_library(pool, &library_id, provider, posters, poster_source).await
        {
            log::warn!("greek free TV periodic refresh failed for {library_id}: {err}");
        }
    }
}

pub fn spawn_periodic_refresh(state: AppState, interval: Duration) {
    if interval.is_zero() {
        return;
    }
    let provider: Arc<dyn GreekFreeTvProvider + Send + Sync> =
        Arc::new(default_greek_free_tv_provider());
    let poster_source: Arc<dyn GreekFreeTvSource> =
        Arc::new(crate::greek_free_tv::ReqwestGreekFreeTvSource::new());
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(interval);
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            ticker.tick().await;
            refresh_all_greek_free_tv_libraries(
                &state.pool,
                provider.as_ref(),
                Some(&state.posters),
                Some(&poster_source),
            )
            .await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::greek_free_tv::provider::{
        ChannelCatalogEntry, GreekFreeTvProvider, GreekFreeTvProviderError,
    };
    use async_trait::async_trait;
    use media_core::LibraryKind;
    use media_db::{
        insert_library, upsert_greek_free_tv_title, GreekFreeTvTitleRecord, LibraryRecord,
    };
    use uuid::Uuid;

    struct FixtureProvider;

    #[async_trait]
    impl GreekFreeTvProvider for FixtureProvider {
        async fn fetch_channel_catalog(
            &self,
            channel_id: &str,
        ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
            Ok(vec![ChannelCatalogEntry {
                channel_id: channel_id.to_string(),
                title: "Mega".to_string(),
                official_page_url: "https://example.test/mega".to_string(),
                poster_source_url: None,
                poster_image_id: None,
            }])
        }
    }

    struct MultiTitleProvider;

    #[async_trait]
    impl GreekFreeTvProvider for MultiTitleProvider {
        async fn fetch_channel_catalog(
            &self,
            channel_id: &str,
        ) -> Result<Vec<ChannelCatalogEntry>, GreekFreeTvProviderError> {
            Ok(vec![
                ChannelCatalogEntry {
                    channel_id: channel_id.to_string(),
                    title: "Show A".to_string(),
                    official_page_url: "https://example.test/a".to_string(),
                    poster_source_url: None,
                    poster_image_id: None,
                },
                ChannelCatalogEntry {
                    channel_id: channel_id.to_string(),
                    title: "Show B".to_string(),
                    official_page_url: "https://example.test/b".to_string(),
                    poster_source_url: None,
                    poster_image_id: None,
                },
            ])
        }
    }

    struct FailMegaProvider;

    #[async_trait]
    impl GreekFreeTvProvider for FailMegaProvider {
        async fn fetch_channel_catalog(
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
                    poster_source_url: None,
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

        let upserted =
            refresh_greek_free_tv_library(&pool, &library_id, &FixtureProvider, None, None)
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

        let upserted =
            refresh_greek_free_tv_library(&pool, &library_id, &MultiTitleProvider, None, None)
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

        let upserted =
            refresh_greek_free_tv_library(&pool, &library_id, &FixtureProvider, None, None)
                .await
                .expect("refresh");
        assert_eq!(upserted, 0);
        let titles = media_db::list_greek_free_tv_titles(&pool)
            .await
            .expect("list");
        assert_eq!(titles, [] as [GreekFreeTvTitleRecord; 0]);
    }

    #[tokio::test]
    async fn refresh_keeps_failed_channel_and_updates_successful_ones() {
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
        let mega_id =
            stable_greek_free_tv_title_id(&library_id, "mega", "https://example.test/mega-keep");
        upsert_greek_free_tv_title(
            &pool,
            &GreekFreeTvTitleRecord {
                id: mega_id,
                library_id: library_id.clone(),
                channel_id: "mega".to_string(),
                title: "Mega keep".to_string(),
                official_page_url: "https://example.test/mega-keep".to_string(),
                poster_image_id: None,
            },
        )
        .await
        .expect("seed mega");

        let upserted =
            refresh_greek_free_tv_library(&pool, &library_id, &FailMegaProvider, None, None)
                .await
                .expect("refresh");
        assert_eq!(upserted, 1);
        let titles = media_db::list_greek_free_tv_titles(&pool)
            .await
            .expect("list");
        assert_eq!(titles.len(), 2);
        assert!(titles.iter().any(|row| row.channel_id == "mega"));
        assert!(titles
            .iter()
            .any(|row| row.official_page_url == "https://example.test/other"));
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
        refresh_all_greek_free_tv_libraries(&pool, &FailMegaProvider, None, None).await;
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
        spawn_periodic_refresh(state, Duration::ZERO);
    }
}
