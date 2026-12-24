use media_core::ProbeResult;
use sqlx::{Sqlite, SqlitePool, Transaction};

use crate::error::DbError;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MediaInfo {
    pub duration_ms: Option<i64>,
    pub video: Vec<VideoStreamRecord>,
    pub audio: Vec<AudioStreamRecord>,
    pub subtitles: Vec<SubtitleStreamRecord>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VideoStreamRecord {
    pub index_n: i32,
    pub codec: Option<String>,
    pub width: Option<i32>,
    pub height: Option<i32>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AudioStreamRecord {
    pub index_n: i32,
    pub codec: Option<String>,
    pub language: Option<String>,
    pub channels: Option<i32>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SubtitleStreamRecord {
    pub index_n: i32,
    pub codec: Option<String>,
    pub language: Option<String>,
}

pub async fn replace_streams_in_transaction(
    tx: &mut Transaction<'_, Sqlite>,
    media_file_id: &str,
    probe: &ProbeResult,
) -> Result<(), DbError> {
    let duration_ms = probe
        .duration_ms
        .map(|v| i64::try_from(v).unwrap_or(i64::MAX));

    sqlx::query("UPDATE media_files SET duration_ms = $1 WHERE id = $2")
        .bind(duration_ms)
        .bind(media_file_id)
        .execute(&mut **tx)
        .await?;

    sqlx::query("DELETE FROM video_streams WHERE media_file_id = $1")
        .bind(media_file_id)
        .execute(&mut **tx)
        .await?;
    sqlx::query("DELETE FROM audio_streams WHERE media_file_id = $1")
        .bind(media_file_id)
        .execute(&mut **tx)
        .await?;
    sqlx::query("DELETE FROM subtitle_streams WHERE media_file_id = $1")
        .bind(media_file_id)
        .execute(&mut **tx)
        .await?;

    for stream in &probe.video {
        let id = format!("{media_file_id}:video:{}", stream.index);
        let width = stream.width.map(|v| i32::try_from(v).unwrap_or(i32::MAX));
        let height = stream.height.map(|v| i32::try_from(v).unwrap_or(i32::MAX));
        sqlx::query(
            "INSERT INTO video_streams (id, media_file_id, index_n, codec, width, height)
             VALUES ($1, $2, $3, $4, $5, $6)",
        )
        .bind(&id)
        .bind(media_file_id)
        .bind(i32::try_from(stream.index).unwrap_or(i32::MAX))
        .bind(&stream.codec)
        .bind(width)
        .bind(height)
        .execute(&mut **tx)
        .await?;
    }

    for stream in &probe.audio {
        let id = format!("{media_file_id}:audio:{}", stream.index);
        let channels = stream
            .channels
            .map(|v| i32::try_from(v).unwrap_or(i32::MAX));
        sqlx::query(
            "INSERT INTO audio_streams (id, media_file_id, index_n, codec, language, channels)
             VALUES ($1, $2, $3, $4, $5, $6)",
        )
        .bind(&id)
        .bind(media_file_id)
        .bind(i32::try_from(stream.index).unwrap_or(i32::MAX))
        .bind(&stream.codec)
        .bind(&stream.language)
        .bind(channels)
        .execute(&mut **tx)
        .await?;
    }

    for stream in &probe.subtitles {
        let id = format!("{media_file_id}:subtitle:{}", stream.index);
        sqlx::query(
            "INSERT INTO subtitle_streams (id, media_file_id, index_n, codec, language)
             VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(&id)
        .bind(media_file_id)
        .bind(i32::try_from(stream.index).unwrap_or(i32::MAX))
        .bind(&stream.codec)
        .bind(&stream.language)
        .execute(&mut **tx)
        .await?;
    }

    Ok(())
}

pub async fn replace_streams_for_file(
    pool: &SqlitePool,
    media_file_id: &str,
    probe: &ProbeResult,
) -> Result<(), DbError> {
    let mut tx = pool.begin().await?;
    replace_streams_in_transaction(&mut tx, media_file_id, probe).await?;
    tx.commit().await?;
    Ok(())
}

pub async fn get_media_info(
    pool: &SqlitePool,
    media_file_id: &str,
) -> Result<Option<MediaInfo>, DbError> {
    let duration_ms =
        sqlx::query_scalar::<_, Option<i64>>("SELECT duration_ms FROM media_files WHERE id = $1")
            .bind(media_file_id)
            .fetch_optional(pool)
            .await?;

    let Some(duration_ms) = duration_ms else {
        return Ok(None);
    };

    let video = sqlx::query_as::<_, VideoStreamRow>(
        "SELECT index_n, codec, width, height FROM video_streams WHERE media_file_id = $1 ORDER BY index_n",
    )
    .bind(media_file_id)
    .fetch_all(pool)
    .await?;

    let audio = sqlx::query_as::<_, AudioStreamRow>(
        "SELECT index_n, codec, language, channels FROM audio_streams WHERE media_file_id = $1 ORDER BY index_n",
    )
    .bind(media_file_id)
    .fetch_all(pool)
    .await?;

    let subtitles = sqlx::query_as::<_, SubtitleStreamRow>(
        "SELECT index_n, codec, language FROM subtitle_streams WHERE media_file_id = $1 ORDER BY index_n",
    )
    .bind(media_file_id)
    .fetch_all(pool)
    .await?;

    Ok(Some(MediaInfo {
        duration_ms,
        video: video
            .into_iter()
            .map(|r| VideoStreamRecord {
                index_n: r.index_n,
                codec: r.codec,
                width: r.width,
                height: r.height,
            })
            .collect(),
        audio: audio
            .into_iter()
            .map(|r| AudioStreamRecord {
                index_n: r.index_n,
                codec: r.codec,
                language: r.language,
                channels: r.channels,
            })
            .collect(),
        subtitles: subtitles
            .into_iter()
            .map(|r| SubtitleStreamRecord {
                index_n: r.index_n,
                codec: r.codec,
                language: r.language,
            })
            .collect(),
    }))
}

#[derive(Debug, sqlx::FromRow)]
struct VideoStreamRow {
    index_n: i32,
    codec: Option<String>,
    width: Option<i32>,
    height: Option<i32>,
}

#[derive(Debug, sqlx::FromRow)]
struct AudioStreamRow {
    index_n: i32,
    codec: Option<String>,
    language: Option<String>,
    channels: Option<i32>,
}

#[derive(Debug, sqlx::FromRow)]
struct SubtitleStreamRow {
    index_n: i32,
    codec: Option<String>,
    language: Option<String>,
}
