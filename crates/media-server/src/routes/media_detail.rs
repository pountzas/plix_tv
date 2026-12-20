use axum::http::StatusCode;
use media_db::{
    effective_duration_ms, get_media_info, get_progress_for_media, is_watched, AudioStreamRecord,
    SubtitleStreamRecord,
};
use serde::Serialize;
use sqlx::SqlitePool;

use super::media_path::{resolve_media_file_id_for_info, resolve_media_path};

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VideoSummaryDto {
    pub codec: Option<String>,
    pub width: Option<i32>,
    pub height: Option<i32>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AudioTrackDto {
    pub index: i32,
    pub codec: Option<String>,
    pub language: Option<String>,
    pub channels: Option<i32>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SubtitleTrackDto {
    pub index: i32,
    pub codec: Option<String>,
    pub language: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MediaPlaybackDetailDto {
    pub file_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    pub duration_ms: Option<u64>,
    pub video: Option<VideoSummaryDto>,
    pub audio_tracks: Vec<AudioTrackDto>,
    pub subtitle_tracks: Vec<SubtitleTrackDto>,
    pub progress_ms: Option<u64>,
    pub watched: bool,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MediaPlaybackDetailFields {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    pub duration_ms: Option<u64>,
    pub video: Option<VideoSummaryDto>,
    pub audio_tracks: Vec<AudioTrackDto>,
    pub subtitle_tracks: Vec<SubtitleTrackDto>,
    pub progress_ms: Option<u64>,
    pub watched: bool,
}

impl From<MediaPlaybackDetailDto> for MediaPlaybackDetailFields {
    fn from(value: MediaPlaybackDetailDto) -> Self {
        Self {
            path: value.path,
            duration_ms: value.duration_ms,
            video: value.video,
            audio_tracks: value.audio_tracks,
            subtitle_tracks: value.subtitle_tracks,
            progress_ms: value.progress_ms,
            watched: value.watched,
        }
    }
}

fn file_name_from_path(path: &str) -> String {
    path.rsplit(['/', '\\'])
        .next()
        .unwrap_or_default()
        .to_string()
}

fn audio_dto(rec: AudioStreamRecord) -> AudioTrackDto {
    AudioTrackDto {
        index: rec.index_n,
        codec: rec.codec,
        language: rec.language,
        channels: rec.channels,
    }
}

fn subtitle_dto(rec: SubtitleStreamRecord) -> SubtitleTrackDto {
    SubtitleTrackDto {
        index: rec.index_n,
        codec: rec.codec,
        language: rec.language,
    }
}

fn u64_from_i64(value: Option<i64>) -> Option<u64> {
    value.and_then(|ms| u64::try_from(ms).ok())
}

pub async fn media_playback_detail(
    pool: &SqlitePool,
    media_id: &str,
    include_absolute_path: bool,
) -> Result<MediaPlaybackDetailDto, StatusCode> {
    let abs_path = resolve_media_path(pool, media_id).await?;
    let file_id = resolve_media_file_id_for_info(pool, media_id, None)
        .await?
        .unwrap_or_else(|| media_id.to_string());
    let file_name = abs_path
        .as_deref()
        .map_or_else(String::new, file_name_from_path);
    let path = if include_absolute_path {
        abs_path
    } else {
        None
    };

    let info = get_media_info(pool, &file_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let probe_duration = info.as_ref().and_then(|i| u64_from_i64(i.duration_ms));
    let (video, audio_tracks, subtitle_tracks) = match info {
        Some(info) => {
            let video = info.video.first().map(|stream| VideoSummaryDto {
                codec: stream.codec.clone(),
                width: stream.width,
                height: stream.height,
            });
            (
                video,
                info.audio.into_iter().map(audio_dto).collect(),
                info.subtitles.into_iter().map(subtitle_dto).collect(),
            )
        }
        None => (None, Vec::new(), Vec::new()),
    };

    let progress_row = get_progress_for_media(pool, media_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let (progress_ms, progress_duration) = match progress_row {
        Some((position, duration)) => (Some(position), duration),
        None => (None, None),
    };
    let mut duration_ms = effective_duration_ms(pool, media_id, progress_duration)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if duration_ms.is_none() {
        duration_ms = probe_duration;
    }
    let watched = progress_ms.is_some_and(|position| is_watched(position, duration_ms));

    Ok(MediaPlaybackDetailDto {
        file_name,
        path,
        duration_ms,
        video,
        audio_tracks,
        subtitle_tracks,
        progress_ms,
        watched,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn file_name_from_windows_path() {
        assert_eq!(
            file_name_from_path(r"C:\Media\Movies\Heat (1995).mkv"),
            "Heat (1995).mkv"
        );
    }

    #[test]
    fn file_name_from_posix_path() {
        assert_eq!(
            file_name_from_path("/media/movies/Heat (1995).mkv"),
            "Heat (1995).mkv"
        );
    }
}
