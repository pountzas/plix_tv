use std::collections::HashMap;

use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::encode_path_segment;
use media_db::{
    effective_duration_ms, episode_has_media_file, get_episode, get_playback_progress, get_season,
    get_show, is_official_page_media, is_watched, list_all_show_aggregate_counts,
    list_episodes_for_show, list_season_episode_counts_for_show, list_shows,
    resume_episode_id_for_show, ProgressMode, SeasonEpisodeCount, ShowEpisodeRecord, ShowRecord,
};
use serde::Serialize;

use crate::auth::{BearerDevice, TrustedLocal};
use crate::parental::viewer_policy;
use crate::AppState;

use super::media_detail::{media_playback_detail, MediaPlaybackDetailFields};

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ShowDto {
    pub id: String,
    pub title: String,
    pub library_id: String,
    pub poster_url: Option<String>,
    pub season_count: i32,
    pub episode_count: i32,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SeasonSummaryDto {
    pub season_number: i32,
    pub episode_count: i32,
    pub expected_episode_count: i32,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ShowDetailDto {
    pub id: String,
    pub title: String,
    pub library_id: String,
    pub poster_url: Option<String>,
    pub season_count: i32,
    pub episode_count: i32,
    pub expected_episode_count: i32,
    pub seasons: Vec<SeasonSummaryDto>,
    pub resume_episode_id: Option<String>,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct EpisodeDto {
    pub id: String,
    pub season_number: i32,
    pub episode_number: i32,
    pub title: Option<String>,
    pub missing: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub progress_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub progress_mode: Option<String>,
    pub watched: bool,
    pub duration_ms: Option<u64>,
}

fn poster_url_for(state: &AppState, show_id: &str) -> Option<String> {
    state
        .posters
        .contains(show_id)
        .then(|| format!("/images/{}", encode_path_segment(show_id)))
}

fn to_dto(
    rec: ShowRecord,
    poster_url: Option<String>,
    season_count: i32,
    episode_count: i32,
) -> ShowDto {
    ShowDto {
        id: rec.id,
        title: rec.title,
        library_id: rec.library_id,
        poster_url,
        season_count,
        episode_count,
    }
}

fn to_season_summary(rec: &SeasonEpisodeCount) -> SeasonSummaryDto {
    SeasonSummaryDto {
        season_number: rec.season_number,
        episode_count: rec.episode_count,
        expected_episode_count: rec.expected_episode_count,
    }
}

fn counts_for_show(counts: &HashMap<String, (i32, i32)>, show_id: &str) -> (i32, i32) {
    counts.get(show_id).copied().unwrap_or((0, 0))
}

pub async fn list_shows_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
) -> Result<Json<Vec<ShowDto>>, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let rows = list_shows(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let aggregate = list_all_show_aggregate_counts(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let counts: HashMap<String, (i32, i32)> = aggregate
        .into_iter()
        .map(|row| (row.show_id, (row.season_count, row.episode_count)))
        .collect();
    Ok(Json(
        rows.into_iter()
            .filter(|rec| policy.allows_title(rec.pegi_age))
            .map(|rec| {
                let show_id = rec.id.clone();
                let poster_url = poster_url_for(&state, &show_id);
                let (season_count, episode_count) = counts_for_show(&counts, &show_id);
                to_dto(rec, poster_url, season_count, episode_count)
            })
            .collect(),
    ))
}

pub async fn get_show_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(show_id): Path<String>,
) -> Result<Json<ShowDetailDto>, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(rec) = get_show(&state.pool, &show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    if !policy.allows_title(rec.pegi_age) {
        return Err(StatusCode::NOT_FOUND);
    }
    let seasons = list_season_episode_counts_for_show(&state.pool, &show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let season_count = i32::try_from(seasons.len()).unwrap_or(i32::MAX);
    let episode_count = seasons.iter().map(|s| s.episode_count).sum();
    let expected_episode_count = seasons.iter().map(|s| s.expected_episode_count).sum();
    let poster_url = poster_url_for(&state, &show_id);
    let resume_episode_id = resume_episode_id_for_show(&state.pool, &show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(ShowDetailDto {
        id: rec.id,
        title: rec.title,
        library_id: rec.library_id,
        poster_url,
        season_count,
        episode_count,
        expected_episode_count,
        seasons: seasons.iter().map(to_season_summary).collect(),
        resume_episode_id,
    }))
}

async fn to_episode_dto(
    state: &AppState,
    rec: ShowEpisodeRecord,
) -> Result<EpisodeDto, StatusCode> {
    let fields = episode_progress_fields(&state.pool, &rec.id).await?;
    Ok(EpisodeDto {
        id: rec.id,
        season_number: rec.season_number,
        episode_number: rec.episode_number,
        title: rec.title,
        missing: rec.missing,
        progress_ms: fields.progress_ms,
        progress_mode: fields.progress_mode,
        watched: fields.watched,
        duration_ms: fields.duration_ms,
    })
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct EpisodeProgressFields {
    pub progress_ms: Option<u64>,
    pub progress_mode: Option<String>,
    pub watched: bool,
    pub duration_ms: Option<u64>,
}

pub(crate) async fn episode_progress_fields(
    pool: &sqlx::SqlitePool,
    episode_id: &str,
) -> Result<EpisodeProgressFields, StatusCode> {
    let is_official = is_official_page_media(pool, episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(progress) = get_playback_progress(pool, episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        let duration_ms = effective_duration_ms(pool, episode_id, None)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        return Ok(EpisodeProgressFields {
            progress_ms: if is_official { None } else { Some(0) },
            progress_mode: None,
            watched: false,
            duration_ms,
        });
    };
    let duration_ms = effective_duration_ms(pool, episode_id, progress.duration_ms)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if is_official {
        if progress.watched {
            return Ok(EpisodeProgressFields {
                progress_ms: None,
                progress_mode: None,
                watched: true,
                duration_ms,
            });
        }
        if progress.position_unknown {
            return Ok(EpisodeProgressFields {
                progress_ms: None,
                progress_mode: Some(ProgressMode::Opened.as_str().to_string()),
                watched: false,
                duration_ms,
            });
        }
        let watched = is_watched(progress.position_ms, duration_ms);
        return Ok(EpisodeProgressFields {
            progress_ms: Some(progress.position_ms),
            progress_mode: Some(ProgressMode::Position.as_str().to_string()),
            watched,
            duration_ms,
        });
    }
    let watched = is_watched(progress.position_ms, duration_ms);
    Ok(EpisodeProgressFields {
        progress_ms: Some(progress.position_ms),
        progress_mode: None,
        watched,
        duration_ms,
    })
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct EpisodeDetailDto {
    pub id: String,
    pub season_number: i32,
    pub episode_number: i32,
    pub title: Option<String>,
    pub show_id: String,
    pub show_title: String,
    pub file_name: String,
    #[serde(flatten)]
    pub playback: MediaPlaybackDetailFields,
}

pub async fn get_episode_detail_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(episode_id): Path<String>,
) -> Result<Json<EpisodeDetailDto>, StatusCode> {
    let Some(episode) = get_episode(&state.pool, &episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    if !episode_has_media_file(&state.pool, &episode_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    {
        return Err(StatusCode::NOT_FOUND);
    }
    let Some(season) = get_season(&state.pool, &episode.season_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    let Some(show) = get_show(&state.pool, &season.show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    if !policy.allows_title(show.pegi_age) {
        return Err(StatusCode::NOT_FOUND);
    }
    let playback = media_playback_detail(&state.pool, &episode_id, trusted.is_some()).await?;
    let file_name = playback.file_name.clone();
    Ok(Json(EpisodeDetailDto {
        id: episode.id,
        season_number: season.season_number,
        episode_number: episode.episode_number,
        title: episode.title,
        show_id: show.id,
        show_title: show.title,
        file_name,
        playback: MediaPlaybackDetailFields::from(playback),
    }))
}

pub async fn list_show_episodes_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(show_id): Path<String>,
) -> Result<Json<Vec<EpisodeDto>>, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted.as_ref(), bearer.as_ref())
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(show) = get_show(&state.pool, &show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };
    if !policy.allows_title(show.pegi_age) {
        return Err(StatusCode::NOT_FOUND);
    }
    let rows = list_episodes_for_show(&state.pool, &show_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let mut episodes = Vec::with_capacity(rows.len());
    for rec in rows {
        episodes.push(to_episode_dto(&state, rec).await?);
    }
    Ok(Json(episodes))
}
