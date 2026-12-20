use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;

use media_core::stable_greek_free_tv_title_id;
use media_db::{get_library, list_greek_free_tv_enabled_channels, list_greek_free_tv_libraries};
use sqlx::SqlitePool;

use crate::greek_free_tv::provider::{ChannelCatalogEntry, GreekFreeTvProvider};
use crate::AppState;

/// Refreshes one Greek free TV library from the provider without touching the filesystem.
pub async fn refresh_greek_free_tv_library(
    pool: &SqlitePool,
    library_id: &str,
    provider: Arc<dyn GreekFreeTvProvider + Send + Sync>,
) -> Result<u32, media_db::DbError> {
    let Some(library) = get_library(pool, library_id).await? else {
        return Err(media_db::DbError::LibraryNotFound(library_id.to_string()));
    };
    media_db::ensure_greek_free_tv_library(&library)?;
    let enabled = list_greek_free_tv_enabled_channels(pool, library_id).await?;
    if enabled.is_empty() {
        delete_all_titles_tx(pool, library_id).await?;
        return Ok(0);
    }
    let enabled_set: HashSet<&str> = enabled.iter().map(String::as_str).collect();
    let mut succeeded_channels: Vec<String> = Vec::new();
    let mut fetched: Vec<ChannelCatalogEntry> = Vec::new();
    for channel_id in &enabled {
        let channel_id = channel_id.clone();
        let fetch_channel_id = channel_id.clone();
        let provider = Arc::clone(&provider);
        let fetch_result =
            tokio::task::spawn_blocking(move || provider.fetch_channel_catalog(&fetch_channel_id))
                .await;
        match fetch_result {
            Ok(Ok(mut entries)) => {
                for entry in &mut entries {
                    if entry.channel_id.is_empty() {
                        entry.channel_id.clone_from(&channel_id);
                    }
                }
                succeeded_channels.push(channel_id);
                fetched.extend(entries);
            }
            Ok(Err(err)) => {
                log::warn!(
                    "greek free TV channel refresh skipped: library_id={library_id} channel_id={channel_id} error={err}"
                );
            }
            Err(join_err) => {
                log::warn!(
                    "greek free TV channel refresh task failed: library_id={library_id} channel_id={channel_id} error={join_err}"
                );
            }
        }
    }

    let stored_channels = list_library_channel_ids(pool, library_id).await?;
    let mut channels_to_clear: HashSet<String> = succeeded_channels.into_iter().collect();
    for channel_id in stored_channels {
        if !enabled_set.contains(channel_id.as_str()) {
            channels_to_clear.insert(channel_id);
        }
    }

    let mut upserted = 0u32;
    let mut tx = pool.begin().await?;
    for channel_id in &channels_to_clear {
        sqlx::query("DELETE FROM greek_free_tv_titles WHERE library_id = ? AND channel_id = ?")
            .bind(library_id)
            .bind(channel_id)
            .execute(&mut *tx)
            .await?;
    }
    for entry in fetched {
        let id =
            stable_greek_free_tv_title_id(library_id, &entry.channel_id, &entry.official_page_url);
        sqlx::query(
            "INSERT INTO greek_free_tv_titles (id, library_id, channel_id, title, official_page_url, poster_image_id)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(library_id, channel_id, official_page_url) DO UPDATE SET
               title = excluded.title,
               poster_image_id = excluded.poster_image_id",
        )
        .bind(&id)
        .bind(library_id)
        .bind(&entry.channel_id)
        .bind(&entry.title)
        .bind(&entry.official_page_url)
        .bind(&entry.poster_image_id)
        .execute(&mut *tx)
        .await?;
        upserted = upserted.saturating_add(1);
    }
    tx.commit().await?;
    Ok(upserted)
}

async fn delete_all_titles_tx(
    pool: &SqlitePool,
    library_id: &str,
) -> Result<(), media_db::DbError> {
    sqlx::query("DELETE FROM greek_free_tv_titles WHERE library_id = ?")
        .bind(library_id)
        .execute(pool)
        .await?;
    Ok(())
}

async fn list_library_channel_ids(
    pool: &SqlitePool,
    library_id: &str,
) -> Result<Vec<String>, media_db::DbError> {
    let rows = sqlx::query_scalar::<_, String>(
        "SELECT DISTINCT channel_id FROM greek_free_tv_titles WHERE library_id = ?",
    )
    .bind(library_id)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

pub async fn refresh_all_greek_free_tv_libraries(
    pool: &SqlitePool,
    provider: Arc<dyn GreekFreeTvProvider + Send + Sync>,
) {
    let Ok(library_ids) = list_greek_free_tv_libraries(pool).await else {
        return;
    };
    for library_id in library_ids {
        let provider = Arc::clone(&provider);
        if let Err(err) = refresh_greek_free_tv_library(pool, &library_id, provider).await {
            log::warn!("greek free TV periodic refresh failed for {library_id}: {err}");
        }
    }
}

pub fn spawn_periodic_refresh(state: AppState, interval: Duration) {
    if interval.is_zero() {
        return;
    }
    let provider: Arc<dyn GreekFreeTvProvider + Send + Sync> =
        Arc::new(crate::greek_free_tv::CompositeGreekFreeTvProvider::live());
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(interval);
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            ticker.tick().await;
            refresh_all_greek_free_tv_libraries(&state.pool, Arc::clone(&provider)).await;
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

        let upserted = refresh_greek_free_tv_library(&pool, &library_id, Arc::new(FixtureProvider))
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
            refresh_greek_free_tv_library(&pool, &library_id, Arc::new(MultiTitleProvider))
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

        let upserted = refresh_greek_free_tv_library(&pool, &library_id, Arc::new(FixtureProvider))
            .await
            .expect("refresh");
        assert_eq!(upserted, 0);
        let titles = media_db::list_greek_free_tv_titles(&pool)
            .await
            .expect("list");
        assert_eq!(titles, [] as [GreekFreeTvTitleRecord; 0]);
    }

    #[tokio::test]
    async fn refresh_upserts_other_channels_when_one_provider_fails() {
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
                    "https://example.test/mega-keep",
                ),
                library_id: library_id.clone(),
                channel_id: "mega".to_string(),
                title: "Mega cached".to_string(),
                official_page_url: "https://example.test/mega-keep".to_string(),
                poster_image_id: None,
            },
        )
        .await
        .expect("seed mega");

        let upserted =
            refresh_greek_free_tv_library(&pool, &library_id, Arc::new(FailMegaProvider))
                .await
                .expect("open channel still refreshes");
        assert_eq!(upserted, 1);
        let titles = media_db::list_greek_free_tv_titles(&pool)
            .await
            .expect("list");
        assert_eq!(titles.len(), 2);
        let mega = titles
            .iter()
            .find(|row| row.channel_id == "mega")
            .expect("failed channel keeps cached mega row");
        assert_eq!(mega.official_page_url, "https://example.test/mega-keep");
        assert_eq!(
            titles
                .iter()
                .find(|row| row.channel_id == "open")
                .expect("open row")
                .official_page_url,
            "https://example.test/other"
        );
    }

    #[tokio::test]
    async fn refresh_clears_titles_only_for_disabled_channels() {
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
                id: stable_greek_free_tv_title_id(&library_id, "open", "https://example.test/open"),
                library_id: library_id.clone(),
                channel_id: "open".to_string(),
                title: "Open stale".to_string(),
                official_page_url: "https://example.test/open".to_string(),
                poster_image_id: None,
            },
        )
        .await
        .expect("seed open");
        media_db::replace_greek_free_tv_enabled_channels(&pool, &library_id, ["mega"])
            .await
            .expect("disable open");

        let upserted = refresh_greek_free_tv_library(&pool, &library_id, Arc::new(FixtureProvider))
            .await
            .expect("refresh");
        assert_eq!(upserted, 1);
        let titles = media_db::list_greek_free_tv_titles(&pool)
            .await
            .expect("list");
        assert_eq!(titles.len(), 1);
        assert_eq!(titles[0].channel_id, "mega");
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
        refresh_all_greek_free_tv_libraries(&pool, Arc::new(FailMegaProvider)).await;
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
