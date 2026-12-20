use std::sync::Arc;
use std::time::Duration;

use crate::greek_free_tv::provider::GreekFreeTvProvider;
use crate::AppState;
use media_db::{
    delete_greek_free_tv_titles_for_library, get_library, list_greek_free_tv_enabled_channels,
    list_greek_free_tv_libraries, upsert_greek_free_tv_title, GreekFreeTvTitleRecord,
};
use sqlx::SqlitePool;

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
        return Ok(0);
    }
    delete_greek_free_tv_titles_for_library(pool, library_id).await?;
    let mut upserted = 0u32;
    for channel_id in enabled {
        let entries = provider.fetch_channel_catalog(&channel_id);
        for entry in entries {
            let id = format!("gftv-{}-{}", library_id, entry.channel_id);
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

pub fn spawn_periodic_refresh(state: AppState, interval: Duration) {
    if interval.is_zero() {
        return;
    }
    let provider: Arc<dyn GreekFreeTvProvider + Send + Sync> =
        Arc::new(crate::greek_free_tv::StubGreekFreeTvProvider);
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(interval);
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            ticker.tick().await;
            if let Ok(library_ids) = list_greek_free_tv_libraries(&state.pool).await {
                for library_id in library_ids {
                    if let Err(err) =
                        refresh_greek_free_tv_library(&state.pool, &library_id, provider.as_ref())
                            .await
                    {
                        log::warn!("greek free TV periodic refresh failed for {library_id}: {err}");
                    }
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::greek_free_tv::provider::{ChannelCatalogEntry, GreekFreeTvProvider};
    use media_core::LibraryKind;
    use media_db::{insert_library, LibraryRecord};
    use uuid::Uuid;

    struct FixtureProvider;

    impl GreekFreeTvProvider for FixtureProvider {
        fn fetch_channel_catalog(&self, channel_id: &str) -> Vec<ChannelCatalogEntry> {
            vec![ChannelCatalogEntry {
                channel_id: channel_id.to_string(),
                title: "Mega".to_string(),
                official_page_url: "https://example.test/mega".to_string(),
                poster_image_id: None,
            }]
        }
    }

    #[tokio::test]
    async fn refresh_upserts_fixture_entries_per_enabled_channel() {
        let dir = tempfile::tempdir().expect("tempdir");
        let db_path = dir.path().join("media.db");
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
}
