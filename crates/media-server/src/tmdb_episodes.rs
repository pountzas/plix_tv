use media_core::{stable_episode_id, stable_season_id};
use media_db::{upsert_tmdb_episode_placeholder, EpisodeRecord, SeasonRecord, ShowRecord};
use sqlx::SqlitePool;

use crate::tmdb::TmdbClient;

pub async fn sync_show_episodes_from_tmdb(
    pool: &SqlitePool,
    client: &TmdbClient,
    show: &ShowRecord,
) {
    let Some(tmdb_id) = show.tmdb_id else {
        return;
    };
    let Some(season_numbers) = client.fetch_tv_season_numbers(tmdb_id).await else {
        return;
    };
    for season_number in season_numbers {
        let Some(episodes) = client
            .fetch_tv_season_episodes(tmdb_id, season_number)
            .await
        else {
            continue;
        };
        let season_id = stable_season_id(&show.id, season_number);
        let season = SeasonRecord {
            id: season_id.clone(),
            show_id: show.id.clone(),
            season_number,
        };
        for episode in episodes {
            let episode_id = stable_episode_id(&season_id, episode.episode_number);
            let row = EpisodeRecord {
                id: episode_id,
                season_id: season.id.clone(),
                episode_number: episode.episode_number,
                title: episode.name,
            };
            if let Err(err) = upsert_tmdb_episode_placeholder(pool, show, &season, &row).await {
                log::warn!(
                    "failed to persist TMDB episode placeholder during library scan: show_id={} season_number={} episode_number={} error={err}",
                    show.id, season_number, episode.episode_number
                );
            }
        }
    }
}
