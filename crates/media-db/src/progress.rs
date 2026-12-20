use std::time::{SystemTime, UNIX_EPOCH};

use sqlx::SqlitePool;

use crate::error::DbError;

const WATCHED_THRESHOLD_PERCENT: u64 = 95;

#[must_use]
pub fn is_watched(position_ms: u64, duration_ms: Option<u64>) -> bool {
    let Some(duration_ms) = duration_ms.filter(|&d| d > 0) else {
        return false;
    };
    let threshold = duration_ms.saturating_mul(WATCHED_THRESHOLD_PERCENT) / 100;
    position_ms >= threshold
}

#[must_use]
pub fn is_in_progress(position_ms: u64, duration_ms: Option<u64>) -> bool {
    position_ms > 0 && !is_watched(position_ms, duration_ms)
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
}

pub async fn put_progress(
    pool: &SqlitePool,
    media_id: &str,
    position_ms: u64,
    duration_ms: Option<u64>,
) -> Result<(), DbError> {
    let position_ms = i64::try_from(position_ms).unwrap_or(i64::MAX);
    let duration_i64 = duration_ms.map(|d| i64::try_from(d).unwrap_or(i64::MAX));
    let updated_at = now_ms();
    sqlx::query(
        "INSERT INTO playback_progress (media_id, position_ms, updated_at, duration_ms)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT(media_id) DO UPDATE SET
           position_ms = excluded.position_ms,
           updated_at = excluded.updated_at,
           duration_ms = COALESCE(excluded.duration_ms, playback_progress.duration_ms)",
    )
    .bind(media_id)
    .bind(position_ms)
    .bind(updated_at)
    .bind(duration_i64)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn get_progress(pool: &SqlitePool, media_id: &str) -> Result<Option<u64>, DbError> {
    let row: Option<i64> =
        sqlx::query_scalar("SELECT position_ms FROM playback_progress WHERE media_id = $1")
            .bind(media_id)
            .fetch_optional(pool)
            .await?;

    Ok(row.and_then(|position_ms| u64::try_from(position_ms).ok()))
}

pub async fn get_progress_for_media(
    pool: &SqlitePool,
    media_id: &str,
) -> Result<Option<(u64, Option<u64>)>, DbError> {
    let row: Option<(i64, Option<i64>)> = sqlx::query_as(
        "SELECT position_ms, duration_ms FROM playback_progress WHERE media_id = $1",
    )
    .bind(media_id)
    .fetch_optional(pool)
    .await?;

    Ok(row.and_then(|(position_ms, duration_ms)| {
        let position = u64::try_from(position_ms).ok()?;
        let duration = duration_ms.and_then(|d| u64::try_from(d).ok());
        Some((position, duration))
    }))
}

/// Effective duration: progress row, else `media_files.duration_ms`.
pub async fn effective_duration_ms(
    pool: &SqlitePool,
    media_id: &str,
    progress_duration_ms: Option<u64>,
) -> Result<Option<u64>, DbError> {
    if let Some(d) = progress_duration_ms {
        return Ok(Some(d));
    }
    let from_file: Option<i64> = sqlx::query_scalar(
        "SELECT MAX(duration_ms) FROM media_files
         WHERE id = $1 OR movie_id = $1 OR episode_id = $1",
    )
    .bind(media_id)
    .fetch_optional(pool)
    .await?;
    Ok(from_file.and_then(|d| u64::try_from(d).ok()))
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ContinueWatchingRecord {
    pub media_id: String,
    pub media_kind: ContinueWatchingKind,
    pub title: String,
    pub show_title: Option<String>,
    pub season_number: Option<i32>,
    pub episode_number: Option<i32>,
    pub show_id: Option<String>,
    pub position_ms: u64,
    pub duration_ms: Option<u64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ContinueWatchingKind {
    Movie,
    Episode,
}

impl ContinueWatchingKind {
    #[must_use]
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Movie => "movie",
            Self::Episode => "episode",
        }
    }
}

type ContinueWatchingRow = (String, i64, Option<i64>, i64);

#[allow(clippy::too_many_lines)]
async fn fetch_continue_watching_rows(
    pool: &SqlitePool,
    limit: i64,
    max_pegi: Option<i32>,
) -> Result<Vec<ContinueWatchingRow>, DbError> {
    Ok(if let Some(max) = max_pegi {
        sqlx::query_as(
            "SELECT pp.media_id, pp.position_ms,
                    COALESCE(
                      pp.duration_ms,
                      (SELECT MAX(mf.duration_ms) FROM media_files mf
                       WHERE mf.id = pp.media_id
                          OR mf.movie_id = pp.media_id
                          OR mf.episode_id = pp.media_id)
                    ) AS duration_ms,
                    pp.updated_at
             FROM playback_progress pp
             WHERE pp.position_ms > 0
               AND (
                 pp.media_id IN (
                   SELECT m.id FROM movies m
                   INNER JOIN libraries lm ON lm.id = m.library_id AND lm.hidden = 0
                   WHERE m.pegi_age IS NOT NULL AND m.pegi_age <= $2
                 )
                 OR pp.media_id IN (
                   SELECT e.id FROM episodes e
                   INNER JOIN seasons s ON s.id = e.season_id
                   INNER JOIN shows sh ON sh.id = s.show_id
                   INNER JOIN libraries ls ON ls.id = sh.library_id AND ls.hidden = 0
                   WHERE sh.pegi_age IS NOT NULL AND sh.pegi_age <= $2
                 )
                 OR pp.media_id IN (
                   SELECT mf.id FROM media_files mf
                   INNER JOIN movies m ON m.id = mf.movie_id
                   INNER JOIN libraries lm ON lm.id = m.library_id AND lm.hidden = 0
                   WHERE m.pegi_age IS NOT NULL AND m.pegi_age <= $2
                 )
                 OR pp.media_id IN (
                   SELECT mf.id FROM media_files mf
                   INNER JOIN episodes e ON e.id = mf.episode_id
                   INNER JOIN seasons s ON s.id = e.season_id
                   INNER JOIN shows sh ON sh.id = s.show_id
                   INNER JOIN libraries ls ON ls.id = sh.library_id AND ls.hidden = 0
                   WHERE sh.pegi_age IS NOT NULL AND sh.pegi_age <= $2
                 )
               )
               AND (COALESCE(
                      pp.duration_ms,
                      (SELECT MAX(mf.duration_ms) FROM media_files mf
                       WHERE mf.id = pp.media_id
                          OR mf.movie_id = pp.media_id
                          OR mf.episode_id = pp.media_id)
                    ) IS NULL
                    OR COALESCE(
                      pp.duration_ms,
                      (SELECT MAX(mf.duration_ms) FROM media_files mf
                       WHERE mf.id = pp.media_id
                          OR mf.movie_id = pp.media_id
                          OR mf.episode_id = pp.media_id)
                    ) <= 0
                    OR pp.position_ms * 100 < COALESCE(
                      pp.duration_ms,
                      (SELECT MAX(mf.duration_ms) FROM media_files mf
                       WHERE mf.id = pp.media_id
                          OR mf.movie_id = pp.media_id
                          OR mf.episode_id = pp.media_id)
                    ) * 95)
             ORDER BY pp.updated_at DESC
             LIMIT $1",
        )
        .bind(limit)
        .bind(max)
        .fetch_all(pool)
        .await?
    } else {
        sqlx::query_as(
            "SELECT pp.media_id, pp.position_ms,
                    COALESCE(
                      pp.duration_ms,
                      (SELECT MAX(mf.duration_ms) FROM media_files mf
                       WHERE mf.id = pp.media_id
                          OR mf.movie_id = pp.media_id
                          OR mf.episode_id = pp.media_id)
                    ) AS duration_ms,
                    pp.updated_at
             FROM playback_progress pp
             WHERE pp.position_ms > 0
               AND (
                 pp.media_id IN (
                   SELECT m.id FROM movies m
                   INNER JOIN libraries lm ON lm.id = m.library_id AND lm.hidden = 0
                 )
                 OR pp.media_id IN (
                   SELECT e.id FROM episodes e
                   INNER JOIN seasons s ON s.id = e.season_id
                   INNER JOIN shows sh ON sh.id = s.show_id
                   INNER JOIN libraries ls ON ls.id = sh.library_id AND ls.hidden = 0
                 )
                 OR pp.media_id IN (
                   SELECT mf.id FROM media_files mf
                   INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
                   WHERE mf.movie_id IS NOT NULL OR mf.episode_id IS NOT NULL
                 )
               )
               AND (COALESCE(
                      pp.duration_ms,
                      (SELECT MAX(mf.duration_ms) FROM media_files mf
                       WHERE mf.id = pp.media_id
                          OR mf.movie_id = pp.media_id
                          OR mf.episode_id = pp.media_id)
                    ) IS NULL
                    OR COALESCE(
                      pp.duration_ms,
                      (SELECT MAX(mf.duration_ms) FROM media_files mf
                       WHERE mf.id = pp.media_id
                          OR mf.movie_id = pp.media_id
                          OR mf.episode_id = pp.media_id)
                    ) <= 0
                    OR pp.position_ms * 100 < COALESCE(
                      pp.duration_ms,
                      (SELECT MAX(mf.duration_ms) FROM media_files mf
                       WHERE mf.id = pp.media_id
                          OR mf.movie_id = pp.media_id
                          OR mf.episode_id = pp.media_id)
                    ) * 95)
             ORDER BY pp.updated_at DESC
             LIMIT $1",
        )
        .bind(limit)
        .fetch_all(pool)
        .await?
    })
}

pub async fn list_continue_watching(
    pool: &SqlitePool,
    limit: u32,
    max_pegi: Option<i32>,
) -> Result<Vec<ContinueWatchingRecord>, DbError> {
    let limit = i64::from(limit.clamp(1, 100));
    let rows = fetch_continue_watching_rows(pool, limit, max_pegi).await?;

    let mut out = Vec::with_capacity(rows.len());
    for (media_id, position_i, duration_i, _updated_at) in rows {
        let Some(position_ms) = u64::try_from(position_i).ok() else {
            continue;
        };
        let duration_ms = duration_i.and_then(|d| u64::try_from(d).ok());
        if !is_in_progress(position_ms, duration_ms) {
            continue;
        }

        if let Some(movie) = super::get_movie(pool, &media_id).await? {
            out.push(ContinueWatchingRecord {
                media_id,
                media_kind: ContinueWatchingKind::Movie,
                title: movie.title,
                show_title: None,
                season_number: None,
                episode_number: None,
                show_id: None,
                position_ms,
                duration_ms,
            });
            continue;
        }

        if let Some(episode) = super::get_episode(pool, &media_id).await? {
            let season = super::get_season(pool, &episode.season_id)
                .await?
                .ok_or(DbError::Sqlx(sqlx::Error::RowNotFound))?;
            let show = super::get_show(pool, &season.show_id)
                .await?
                .ok_or(DbError::Sqlx(sqlx::Error::RowNotFound))?;
            let title = episode.title.unwrap_or_else(|| show.title.clone());
            out.push(ContinueWatchingRecord {
                media_id: episode.id,
                media_kind: ContinueWatchingKind::Episode,
                title,
                show_title: Some(show.title),
                season_number: Some(season.season_number),
                episode_number: Some(episode.episode_number),
                show_id: Some(show.id),
                position_ms,
                duration_ms,
            });
            continue;
        }

        let file_keys: Option<(Option<String>, Option<String>)> = sqlx::query_as(
            "SELECT mf.movie_id, mf.episode_id FROM media_files mf
             INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
             WHERE mf.id = $1",
        )
        .bind(&media_id)
        .fetch_optional(pool)
        .await?;

        let Some((movie_id, episode_id)) = file_keys else {
            continue;
        };
        if let Some(movie_id) = movie_id {
            if let Some(movie) = super::get_movie(pool, &movie_id).await? {
                out.push(ContinueWatchingRecord {
                    media_id,
                    media_kind: ContinueWatchingKind::Movie,
                    title: movie.title,
                    show_title: None,
                    season_number: None,
                    episode_number: None,
                    show_id: None,
                    position_ms,
                    duration_ms,
                });
                continue;
            }
        }
        if let Some(episode_id) = episode_id {
            if let Some(episode) = super::get_episode(pool, &episode_id).await? {
                let season = super::get_season(pool, &episode.season_id)
                    .await?
                    .ok_or(DbError::Sqlx(sqlx::Error::RowNotFound))?;
                let show = super::get_show(pool, &season.show_id)
                    .await?
                    .ok_or(DbError::Sqlx(sqlx::Error::RowNotFound))?;
                let title = episode.title.unwrap_or_else(|| show.title.clone());
                out.push(ContinueWatchingRecord {
                    media_id,
                    media_kind: ContinueWatchingKind::Episode,
                    title,
                    show_title: Some(show.title),
                    season_number: Some(season.season_number),
                    episode_number: Some(episode.episode_number),
                    show_id: Some(show.id),
                    position_ms,
                    duration_ms,
                });
            }
        }
    }
    Ok(out)
}

pub async fn resume_episode_id_for_show(
    pool: &SqlitePool,
    show_id: &str,
) -> Result<Option<String>, DbError> {
    let rows: Vec<(String, i64, Option<i64>, i64)> = sqlx::query_as(
        "SELECT e.id, pp.position_ms, pp.duration_ms, pp.updated_at
         FROM episodes e
         INNER JOIN seasons s ON s.id = e.season_id
         INNER JOIN playback_progress pp ON pp.media_id = e.id
         WHERE s.show_id = $1
         ORDER BY pp.updated_at DESC",
    )
    .bind(show_id)
    .fetch_all(pool)
    .await?;

    for (episode_id, position_i, progress_duration, _) in rows {
        let Some(position_ms) = u64::try_from(position_i).ok() else {
            continue;
        };
        let progress_duration = progress_duration.and_then(|d| u64::try_from(d).ok());
        let duration_ms = effective_duration_ms(pool, &episode_id, progress_duration).await?;
        if is_in_progress(position_ms, duration_ms) {
            return Ok(Some(episode_id));
        }
    }
    Ok(None)
}
