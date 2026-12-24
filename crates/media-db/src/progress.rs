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
    is_in_progress_local(position_ms, duration_ms)
}

#[must_use]
pub fn is_in_progress_local(position_ms: u64, duration_ms: Option<u64>) -> bool {
    position_ms > 0 && !is_watched(position_ms, duration_ms)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProgressMode {
    Opened,
    Position,
}

impl ProgressMode {
    #[must_use]
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Opened => "opened",
            Self::Position => "position",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlaybackProgress {
    pub position_ms: u64,
    pub position_unknown: bool,
    pub watched: bool,
    pub duration_ms: Option<u64>,
}

#[must_use]
pub fn is_in_progress_official(progress: &PlaybackProgress) -> bool {
    if progress.watched {
        return false;
    }
    if progress.position_unknown {
        return true;
    }
    let Some(duration_ms) = progress.duration_ms.filter(|&d| d > 0) else {
        return false;
    };
    progress.position_ms > 0 && !is_watched(progress.position_ms, Some(duration_ms))
}

pub async fn is_official_page_media(pool: &SqlitePool, media_id: &str) -> Result<bool, DbError> {
    if official_greek_title_exists(pool, media_id).await? {
        return Ok(true);
    }
    let episode_in_greek: Option<i64> = sqlx::query_scalar(
        "SELECT 1 FROM episodes e
         INNER JOIN seasons s ON s.id = e.season_id
         INNER JOIN shows sh ON sh.id = s.show_id
         INNER JOIN libraries l ON l.id = sh.library_id AND l.kind = 'greek_free_tv' AND l.hidden = 0
         WHERE e.id = $1",
    )
    .bind(media_id)
    .fetch_optional(pool)
    .await?;
    Ok(episode_in_greek.is_some())
}

async fn official_greek_title_exists(pool: &SqlitePool, media_id: &str) -> Result<bool, DbError> {
    let found: Option<i64> = sqlx::query_scalar(
        "SELECT 1 FROM greek_free_tv_titles t
         INNER JOIN libraries l ON l.id = t.library_id AND l.kind = 'greek_free_tv' AND l.hidden = 0
         WHERE t.id = $1",
    )
    .bind(media_id)
    .fetch_optional(pool)
    .await?;
    Ok(found.is_some())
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
        "INSERT INTO playback_progress (media_id, position_ms, updated_at, duration_ms, watched, position_unknown)
         VALUES ($1, $2, $3, $4, 0, 0)
         ON CONFLICT(media_id) DO UPDATE SET
           position_ms = excluded.position_ms,
           updated_at = excluded.updated_at,
           duration_ms = COALESCE(excluded.duration_ms, playback_progress.duration_ms),
           watched = 0,
           position_unknown = 0",
    )
    .bind(media_id)
    .bind(position_ms)
    .bind(updated_at)
    .bind(duration_i64)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn record_opened(pool: &SqlitePool, media_id: &str) -> Result<(), DbError> {
    if !is_official_page_media(pool, media_id).await? {
        return Err(DbError::NotOfficialPageMedia(media_id.to_string()));
    }
    let updated_at = now_ms();
    sqlx::query(
        "INSERT INTO playback_progress (media_id, position_ms, updated_at, duration_ms, watched, position_unknown)
         VALUES ($1, 0, $2, NULL, 0, 1)
         ON CONFLICT(media_id) DO UPDATE SET
           updated_at = excluded.updated_at,
           watched = 0,
           position_unknown = 1",
    )
    .bind(media_id)
    .bind(updated_at)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn set_progress_watched(
    pool: &SqlitePool,
    media_id: &str,
    watched: bool,
) -> Result<(), DbError> {
    if !is_official_page_media(pool, media_id).await? {
        return Err(DbError::NotOfficialPageMedia(media_id.to_string()));
    }
    let updated_at = now_ms();
    if watched {
        sqlx::query(
            "INSERT INTO playback_progress (media_id, position_ms, updated_at, duration_ms, watched, position_unknown)
             VALUES ($1, 0, $2, NULL, 1, 1)
             ON CONFLICT(media_id) DO UPDATE SET
               watched = 1,
               updated_at = excluded.updated_at",
        )
        .bind(media_id)
        .bind(updated_at)
        .execute(pool)
        .await?;
    } else {
        sqlx::query(
            "UPDATE playback_progress SET watched = 0, updated_at = $1 WHERE media_id = $2",
        )
        .bind(updated_at)
        .bind(media_id)
        .execute(pool)
        .await?;
    }
    Ok(())
}

pub async fn get_playback_progress(
    pool: &SqlitePool,
    media_id: &str,
) -> Result<Option<PlaybackProgress>, DbError> {
    let row: Option<(i64, i64, i64, Option<i64>)> = sqlx::query_as(
        "SELECT position_ms, position_unknown, watched, duration_ms FROM playback_progress WHERE media_id = $1",
    )
    .bind(media_id)
    .fetch_optional(pool)
    .await?;
    Ok(
        row.and_then(|(position_ms, position_unknown, watched, duration_ms)| {
            let position_ms = u64::try_from(position_ms).ok()?;
            let duration_ms = duration_ms.and_then(|d| u64::try_from(d).ok());
            Some(PlaybackProgress {
                position_ms,
                position_unknown: position_unknown != 0,
                watched: watched != 0,
                duration_ms,
            })
        }),
    )
}

pub async fn get_progress(pool: &SqlitePool, media_id: &str) -> Result<Option<u64>, DbError> {
    let Some(progress) = get_playback_progress(pool, media_id).await? else {
        return Ok(None);
    };
    if progress.position_unknown {
        return Ok(None);
    }
    Ok(Some(progress.position_ms))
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
    pub position_ms: Option<u64>,
    pub progress_mode: ProgressMode,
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

type ContinueWatchingRow = (String, i64, Option<i64>, i64, i64, i64);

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
                    pp.updated_at,
                    pp.watched,
                    pp.position_unknown
             FROM playback_progress pp
             WHERE pp.watched = 0
               AND pp.media_id IN (
                 SELECT m.id FROM movies m
                 INNER JOIN libraries lm ON lm.id = m.library_id AND lm.hidden = 0
                 WHERE m.pegi_age IS NOT NULL AND m.pegi_age <= $2
                 UNION
                 SELECT e.id FROM episodes e
                 INNER JOIN seasons s ON s.id = e.season_id
                 INNER JOIN shows sh ON sh.id = s.show_id
                 INNER JOIN libraries ls ON ls.id = sh.library_id AND ls.hidden = 0
                 WHERE sh.pegi_age IS NOT NULL AND sh.pegi_age <= $2
                 UNION
                 SELECT mf.id FROM media_files mf
                 INNER JOIN movies m ON m.id = mf.movie_id
                 INNER JOIN libraries lm ON lm.id = m.library_id AND lm.hidden = 0
                 WHERE m.pegi_age IS NOT NULL AND m.pegi_age <= $2
                 UNION
                 SELECT mf.id FROM media_files mf
                 INNER JOIN episodes e ON e.id = mf.episode_id
                 INNER JOIN seasons s ON s.id = e.season_id
                 INNER JOIN shows sh ON sh.id = s.show_id
                 INNER JOIN libraries ls ON ls.id = sh.library_id AND ls.hidden = 0
                 WHERE sh.pegi_age IS NOT NULL AND sh.pegi_age <= $2
               )
               AND (
                 pp.position_unknown = 1
                 OR (pp.position_ms > 0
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
                          ) * 95))
               )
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
                    pp.updated_at,
                    pp.watched,
                    pp.position_unknown
             FROM playback_progress pp
             WHERE pp.watched = 0
               AND pp.media_id IN (
                 SELECT m.id FROM movies m
                 INNER JOIN libraries lm ON lm.id = m.library_id AND lm.hidden = 0
                 UNION
                 SELECT e.id FROM episodes e
                 INNER JOIN seasons s ON s.id = e.season_id
                 INNER JOIN shows sh ON sh.id = s.show_id
                 INNER JOIN libraries ls ON ls.id = sh.library_id AND ls.hidden = 0
                 UNION
                 SELECT mf.id FROM media_files mf
                 INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
                 WHERE mf.movie_id IS NOT NULL OR mf.episode_id IS NOT NULL
                 UNION
                 SELECT t.id FROM greek_free_tv_titles t
                 INNER JOIN libraries lg ON lg.id = t.library_id
                   AND lg.kind = 'greek_free_tv' AND lg.hidden = 0
               )
               AND (
                 pp.position_unknown = 1
                 OR (pp.position_ms > 0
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
                          ) * 95))
               )
             ORDER BY pp.updated_at DESC
             LIMIT $1",
        )
        .bind(limit)
        .fetch_all(pool)
        .await?
    })
}

#[allow(clippy::too_many_lines)]
pub async fn list_continue_watching(
    pool: &SqlitePool,
    limit: u32,
    max_pegi: Option<i32>,
) -> Result<Vec<ContinueWatchingRecord>, DbError> {
    let limit = i64::from(limit.clamp(1, 100));
    let rows = fetch_continue_watching_rows(pool, limit, max_pegi).await?;

    let mut out = Vec::with_capacity(rows.len());
    for (media_id, position_i, duration_i, _updated_at, _watched, position_unknown_i) in rows {
        let Some(position_ms) = u64::try_from(position_i).ok() else {
            continue;
        };
        let duration_ms = duration_i.and_then(|d| u64::try_from(d).ok());
        let progress = PlaybackProgress {
            position_ms,
            position_unknown: position_unknown_i != 0,
            watched: false,
            duration_ms,
        };
        let is_official = is_official_page_media(pool, &media_id).await?;
        let Some((position_ms, progress_mode)) =
            continue_watching_progress_fields(&progress, is_official)
        else {
            continue;
        };

        if let Some(greek_title) = fetch_greek_free_tv_title(pool, &media_id).await? {
            out.push(ContinueWatchingRecord {
                media_id,
                media_kind: ContinueWatchingKind::Movie,
                title: greek_title.title,
                show_title: None,
                season_number: None,
                episode_number: None,
                show_id: None,
                position_ms,
                progress_mode,
                duration_ms,
            });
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
                progress_mode,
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
                progress_mode,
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
                    progress_mode,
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
                    progress_mode,
                    duration_ms,
                });
            }
        }
    }
    Ok(out)
}

struct GreekTitleRow {
    title: String,
}

async fn fetch_greek_free_tv_title(
    pool: &SqlitePool,
    title_id: &str,
) -> Result<Option<GreekTitleRow>, DbError> {
    let row: Option<String> = sqlx::query_scalar(
        "SELECT t.title FROM greek_free_tv_titles t
         INNER JOIN libraries l ON l.id = t.library_id AND l.kind = 'greek_free_tv' AND l.hidden = 0
         WHERE t.id = $1",
    )
    .bind(title_id)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(|title| GreekTitleRow { title }))
}

#[must_use]
fn continue_watching_progress_fields(
    progress: &PlaybackProgress,
    is_official: bool,
) -> Option<(Option<u64>, ProgressMode)> {
    if is_official {
        if !is_in_progress_official(progress) {
            return None;
        }
        if progress.position_unknown {
            return Some((None, ProgressMode::Opened));
        }
        return Some((Some(progress.position_ms), ProgressMode::Position));
    }
    if progress.position_unknown {
        return None;
    }
    if !is_in_progress_local(progress.position_ms, progress.duration_ms) {
        return None;
    }
    Some((Some(progress.position_ms), ProgressMode::Position))
}

pub async fn resume_episode_id_for_show(
    pool: &SqlitePool,
    show_id: &str,
) -> Result<Option<String>, DbError> {
    let rows: Vec<(String, i64, Option<i64>, i64, i64, i64)> = sqlx::query_as(
        "SELECT e.id, pp.position_ms, pp.duration_ms, pp.updated_at, pp.watched, pp.position_unknown
         FROM episodes e
         INNER JOIN seasons s ON s.id = e.season_id
         INNER JOIN playback_progress pp ON pp.media_id = e.id
         WHERE s.show_id = $1 AND pp.watched = 0
         ORDER BY pp.updated_at DESC",
    )
    .bind(show_id)
    .fetch_all(pool)
    .await?;

    for (episode_id, position_i, progress_duration, _, _, position_unknown_i) in rows {
        let Some(position_ms) = u64::try_from(position_i).ok() else {
            continue;
        };
        let progress_duration = progress_duration.and_then(|d| u64::try_from(d).ok());
        let duration_ms = effective_duration_ms(pool, &episode_id, progress_duration).await?;
        let progress = PlaybackProgress {
            position_ms,
            position_unknown: position_unknown_i != 0,
            watched: false,
            duration_ms,
        };
        let is_official = is_official_page_media(pool, &episode_id).await?;
        if is_official {
            if is_in_progress_official(&progress) {
                return Ok(Some(episode_id));
            }
        } else if is_in_progress_local(progress.position_ms, progress.duration_ms) {
            return Ok(Some(episode_id));
        }
    }
    Ok(None)
}
