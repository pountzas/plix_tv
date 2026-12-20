use media_core::stable_media_file_id;
use sqlx::SqlitePool;

use crate::error::DbError;
use crate::media_info::{get_media_info, replace_streams_in_transaction};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MediaFileVersionRecord {
    pub id: String,
    pub path: String,
    pub edition: Option<String>,
    pub max_height: Option<i32>,
}

type LegacyMediaFileRow = (
    String,
    String,
    String,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<i64>,
);

/// Rewrites rows where `media_files.id` still equals the title id (pre-#191 libraries).
pub async fn rewrite_legacy_media_file_ids(pool: &SqlitePool) -> Result<(), DbError> {
    let rows: Vec<LegacyMediaFileRow> = sqlx::query_as(
        "SELECT id, library_id, path, movie_id, episode_id, edition, duration_ms
         FROM media_files
         WHERE (movie_id IS NOT NULL AND id = movie_id)
            OR (episode_id IS NOT NULL AND id = episode_id)",
    )
    .fetch_all(pool)
    .await?;

    for row in rows {
        let (id, library_id, path, movie_id, episode_id, edition, duration_ms) = row;
        let new_id = stable_media_file_id(&library_id, &path);
        if new_id == id {
            continue;
        }
        rewrite_one_media_file_id(
            pool,
            &id,
            &library_id,
            &path,
            movie_id.as_deref(),
            episode_id.as_deref(),
            edition.as_deref(),
            duration_ms,
            &new_id,
        )
        .await?;
    }
    Ok(())
}

#[allow(clippy::too_many_arguments)]
async fn rewrite_one_media_file_id(
    pool: &SqlitePool,
    old_id: &str,
    library_id: &str,
    path: &str,
    movie_id: Option<&str>,
    episode_id: Option<&str>,
    edition: Option<&str>,
    duration_ms: Option<i64>,
    new_id: &str,
) -> Result<(), DbError> {
    let probe = get_media_info(pool, old_id)
        .await?
        .map(|info| media_core::ProbeResult {
            container: String::new(),
            duration_ms: info.duration_ms.and_then(|ms| u64::try_from(ms).ok()),
            video: info
                .video
                .into_iter()
                .map(|v| media_core::VideoStream {
                    index: u32::try_from(v.index_n).unwrap_or(0),
                    codec: v.codec.unwrap_or_default(),
                    width: v.width.and_then(|w| u32::try_from(w).ok()),
                    height: v.height.and_then(|h| u32::try_from(h).ok()),
                })
                .collect(),
            audio: info
                .audio
                .into_iter()
                .map(|a| media_core::AudioStream {
                    index: u32::try_from(a.index_n).unwrap_or(0),
                    codec: a.codec.unwrap_or_default(),
                    language: a.language,
                    channels: a.channels.and_then(|c| u32::try_from(c).ok()),
                })
                .collect(),
            subtitles: info
                .subtitles
                .into_iter()
                .map(|s| media_core::SubtitleStream {
                    index: u32::try_from(s.index_n).unwrap_or(0),
                    codec: s.codec.unwrap_or_default(),
                    language: s.language,
                })
                .collect(),
        });

    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM video_streams WHERE media_file_id = $1")
        .bind(old_id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM audio_streams WHERE media_file_id = $1")
        .bind(old_id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM subtitle_streams WHERE media_file_id = $1")
        .bind(old_id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM media_files WHERE id = $1")
        .bind(old_id)
        .execute(&mut *tx)
        .await?;
    sqlx::query(
        "INSERT INTO media_files (id, library_id, path, movie_id, episode_id, duration_ms, edition)
         VALUES ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(new_id)
    .bind(library_id)
    .bind(path)
    .bind(movie_id)
    .bind(episode_id)
    .bind(duration_ms)
    .bind(edition)
    .execute(&mut *tx)
    .await?;
    if let Some(ref probe) = probe {
        replace_streams_in_transaction(&mut tx, new_id, probe).await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn list_movie_media_file_versions(
    pool: &SqlitePool,
    movie_id: &str,
) -> Result<Vec<MediaFileVersionRecord>, DbError> {
    let rows: Vec<(String, String, Option<String>, Option<i32>)> = sqlx::query_as(
        "SELECT mf.id, mf.path, mf.edition,
         (SELECT MAX(v.height) FROM video_streams v WHERE v.media_file_id = mf.id) AS max_height
         FROM media_files mf
         INNER JOIN movies m ON m.id = mf.movie_id
         INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
         WHERE mf.movie_id = $1
         ORDER BY max_height DESC, mf.path ASC",
    )
    .bind(movie_id)
    .fetch_all(pool)
    .await?;
    Ok(map_version_rows(rows))
}

pub async fn list_episode_media_file_versions(
    pool: &SqlitePool,
    episode_id: &str,
) -> Result<Vec<MediaFileVersionRecord>, DbError> {
    let rows: Vec<(String, String, Option<String>, Option<i32>)> = sqlx::query_as(
        "SELECT mf.id, mf.path, mf.edition,
         (SELECT MAX(v.height) FROM video_streams v WHERE v.media_file_id = mf.id) AS max_height
         FROM media_files mf
         INNER JOIN episodes e ON e.id = mf.episode_id
         INNER JOIN seasons s ON s.id = e.season_id
         INNER JOIN shows sh ON sh.id = s.show_id
         INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
         WHERE mf.episode_id = $1
         ORDER BY max_height DESC, mf.path ASC",
    )
    .bind(episode_id)
    .fetch_all(pool)
    .await?;
    Ok(map_version_rows(rows))
}

fn map_version_rows(
    rows: Vec<(String, String, Option<String>, Option<i32>)>,
) -> Vec<MediaFileVersionRecord> {
    rows.into_iter()
        .map(|(id, path, edition, max_height)| MediaFileVersionRecord {
            id,
            path,
            edition,
            max_height,
        })
        .collect()
}

pub async fn get_media_file_row(
    pool: &SqlitePool,
    file_id: &str,
) -> Result<Option<MediaFileVersionRecord>, DbError> {
    let row: Option<(String, String, Option<String>, Option<i32>)> = sqlx::query_as(
        "SELECT mf.id, mf.path, mf.edition,
         (SELECT MAX(v.height) FROM video_streams v WHERE v.media_file_id = mf.id) AS max_height
         FROM media_files mf
         INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
         WHERE mf.id = $1",
    )
    .bind(file_id)
    .fetch_optional(pool)
    .await?;
    Ok(
        row.map(|(id, path, edition, max_height)| MediaFileVersionRecord {
            id,
            path,
            edition,
            max_height,
        }),
    )
}

pub async fn media_file_exists_visible(pool: &SqlitePool, file_id: &str) -> Result<bool, DbError> {
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM media_files mf
         INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
         WHERE mf.id = $1",
    )
    .bind(file_id)
    .fetch_one(pool)
    .await?;
    Ok(count > 0)
}

pub async fn episode_media_file_exists_visible(
    pool: &SqlitePool,
    file_id: &str,
) -> Result<bool, DbError> {
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM media_files mf
         INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
         WHERE mf.id = $1 AND mf.episode_id IS NOT NULL",
    )
    .bind(file_id)
    .fetch_one(pool)
    .await?;
    Ok(count > 0)
}

pub async fn build_version_candidates(
    pool: &SqlitePool,
    versions: &[MediaFileVersionRecord],
) -> Result<Vec<media_core::VersionCandidate>, DbError> {
    let mut out = Vec::with_capacity(versions.len());
    for version in versions {
        let max_height = version.max_height.and_then(|h| u32::try_from(h).ok());
        let container = version.path.rsplit('.').next().unwrap_or("mkv").to_string();
        let probe = get_media_info(pool, &version.id)
            .await?
            .map(|info| media_core::ProbeResult {
                container: container.clone(),
                duration_ms: info.duration_ms.and_then(|ms| u64::try_from(ms).ok()),
                video: info
                    .video
                    .into_iter()
                    .map(|v| media_core::VideoStream {
                        index: u32::try_from(v.index_n).unwrap_or(0),
                        codec: v.codec.unwrap_or_default(),
                        width: v.width.and_then(|w| u32::try_from(w).ok()),
                        height: v.height.and_then(|h| u32::try_from(h).ok()),
                    })
                    .collect(),
                audio: info
                    .audio
                    .into_iter()
                    .map(|a| media_core::AudioStream {
                        index: u32::try_from(a.index_n).unwrap_or(0),
                        codec: a.codec.unwrap_or_default(),
                        language: a.language,
                        channels: a.channels.and_then(|c| u32::try_from(c).ok()),
                    })
                    .collect(),
                subtitles: vec![],
            });
        out.push(media_core::VersionCandidate {
            file_id: version.id.clone(),
            max_height,
            probe,
        });
    }
    Ok(out)
}

pub async fn pick_default_file_for_title(
    pool: &SqlitePool,
    title_id: &str,
    caps: Option<&media_core::ClientCapabilities>,
) -> Result<Option<String>, DbError> {
    let versions = if get_movie(pool, title_id).await?.is_some() {
        list_movie_media_file_versions(pool, title_id).await?
    } else if get_episode(pool, title_id).await?.is_some() {
        list_episode_media_file_versions(pool, title_id).await?
    } else {
        return Ok(None);
    };
    if versions.is_empty() {
        return Ok(None);
    }
    let candidates = build_version_candidates(pool, &versions).await?;
    Ok(media_core::pick_default_media_file_id(&candidates, caps))
}

async fn get_movie(
    pool: &SqlitePool,
    id: &str,
) -> Result<Option<crate::catalog::MovieRecord>, DbError> {
    crate::catalog::get_movie(pool, id).await
}

async fn get_episode(
    pool: &SqlitePool,
    id: &str,
) -> Result<Option<crate::catalog::EpisodeRecord>, DbError> {
    crate::catalog::get_episode(pool, id).await
}

pub async fn ensure_media_file_migrations(pool: &SqlitePool) -> Result<(), DbError> {
    rewrite_legacy_media_file_ids(pool).await
}
