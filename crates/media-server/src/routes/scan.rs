use std::path::Path;
use std::sync::Arc;

use axum::extract::{Extension, Path as AxumPath, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use media_core::{
    scan_library_with_progress, LibraryKind, Probe, ProbeError, ProbeResult, ScanLibrary,
    ScanSummary,
};
use media_db::{
    get_library, get_library_scan, get_show_in_library, list_movies_for_library,
    list_shows_for_library, scan_memories_library_for_record, scan_music_library,
    set_movie_pegi_age, set_movie_tmdb_id_if_null, set_show_pegi_age, set_show_tmdb_id_if_null,
    upsert_library_scan, LibraryRecord, LibraryScanRecord,
};
use serde::{Deserialize, Serialize};
use time::format_description::well_known::Rfc3339;
use time::OffsetDateTime;

use crate::auth::{require_trusted_local, TrustedLocal};
use crate::db_catalog::DbCatalog;
use crate::scan_registry::ScanGuard;
use crate::tmdb_episodes::sync_show_episodes_from_tmdb;
use crate::AppState;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScanSummaryDto {
    pub files_seen: u32,
    pub movies_upserted: u32,
    pub episodes_upserted: u32,
    pub tracks_upserted: u32,
}

impl From<ScanSummary> for ScanSummaryDto {
    fn from(summary: ScanSummary) -> Self {
        Self {
            files_seen: summary.files_seen,
            movies_upserted: summary.movies_upserted,
            episodes_upserted: summary.episodes_upserted,
            tracks_upserted: 0,
        }
    }
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LibraryScanStatusDto {
    pub state: ScanStateDto,
    pub files_seen: u32,
    pub files_total: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub started_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub finished_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_summary: Option<ScanSummaryDto>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_error_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum ScanStateDto {
    Idle,
    Scanning,
}

#[derive(Debug, Deserialize)]
pub struct ScanLibraryQuery {
    #[serde(default, rename = "async")]
    pub is_async: bool,
}

struct LogProbe {
    inner: Arc<dyn Probe + Send + Sync>,
}

impl Probe for LogProbe {
    fn probe(&self, path: &Path) -> Result<ProbeResult, ProbeError> {
        match self.inner.probe(path) {
            ok @ Ok(_) => ok,
            Err(err) => {
                log::warn!(
                    "skipping probe during library scan: path={} error={err}",
                    path.display()
                );
                Err(err)
            }
        }
    }
}

async fn persist_scan(
    pool: &sqlx::SqlitePool,
    library_id: &str,
    dto: &ScanSummaryDto,
) -> Result<(), StatusCode> {
    let finished_at = OffsetDateTime::now_utc()
        .format(&Rfc3339)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    upsert_library_scan(
        pool,
        &LibraryScanRecord {
            library_id: library_id.to_string(),
            files_seen: i64::from(dto.files_seen),
            movies_upserted: i64::from(dto.movies_upserted),
            episodes_upserted: i64::from(dto.episodes_upserted),
            tracks_upserted: i64::from(dto.tracks_upserted),
            finished_at,
        },
    )
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

fn record_to_summary(record: &LibraryScanRecord) -> ScanSummaryDto {
    ScanSummaryDto {
        files_seen: u32::try_from(record.files_seen).unwrap_or(0),
        movies_upserted: u32::try_from(record.movies_upserted).unwrap_or(0),
        episodes_upserted: u32::try_from(record.episodes_upserted).unwrap_or(0),
        tracks_upserted: u32::try_from(record.tracks_upserted).unwrap_or(0),
    }
}

fn idle_scan_status(
    state: &AppState,
    library_id: &str,
    last: Option<&LibraryScanRecord>,
) -> LibraryScanStatusDto {
    let last_error = state.library_scans.get_last_error(library_id);
    LibraryScanStatusDto {
        state: ScanStateDto::Idle,
        files_seen: 0,
        files_total: 0,
        started_at: None,
        finished_at: last.as_ref().map(|row| row.finished_at.clone()),
        last_summary: last.map(record_to_summary),
        last_error: last_error.as_ref().map(|e| e.message.clone()),
        last_error_at: last_error.and_then(|e| e.at.format(&Rfc3339).ok()),
    }
}

pub async fn get_library_scan_handler(
    State(state): State<AppState>,
    AxumPath(library_id): AxumPath<String>,
) -> Result<Json<LibraryScanStatusDto>, StatusCode> {
    let Some(_library) = get_library(&state.pool, &library_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };

    if let Some(active) = state.library_scans.get_active(&library_id) {
        return Ok(Json(LibraryScanStatusDto {
            state: ScanStateDto::Scanning,
            files_seen: active.files_seen,
            files_total: active.files_total,
            started_at: active.started_at.format(&Rfc3339).ok(),
            finished_at: None,
            last_summary: None,
            last_error: None,
            last_error_at: None,
        }));
    }

    let last = get_library_scan(&state.pool, &library_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(idle_scan_status(&state, &library_id, last.as_ref())))
}

pub async fn scan_library_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    AxumPath(library_id): AxumPath<String>,
    Query(query): Query<ScanLibraryQuery>,
) -> Result<Response, StatusCode> {
    require_trusted_local(trusted)?;
    let Some(library) = get_library(&state.pool, &library_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };

    let Some(guard) = state.library_scans.try_begin(&library_id) else {
        return Err(StatusCode::CONFLICT);
    };

    if query.is_async {
        let run_state = state.clone();
        let run_library = library.clone();
        let library_id_for_status = library_id.clone();
        tokio::spawn(async move {
            let library_id_log = guard.id().to_string();
            match run_library_scan(run_state.clone(), run_library, guard).await {
                Ok(_) => {}
                Err(status) => {
                    log::warn!(
                        "async library scan failed: library_id={library_id_log} http_status={status}"
                    );
                }
            }
        });

        let active = state
            .library_scans
            .get_active(&library_id_for_status)
            .unwrap_or_else(|| crate::scan_registry::ActiveLibraryScan {
                files_seen: 0,
                files_total: 0,
                started_at: OffsetDateTime::now_utc(),
            });
        return Ok((
            StatusCode::ACCEPTED,
            Json(LibraryScanStatusDto {
                state: ScanStateDto::Scanning,
                files_seen: active.files_seen,
                files_total: active.files_total,
                started_at: active.started_at.format(&Rfc3339).ok(),
                finished_at: None,
                last_summary: None,
                last_error: None,
                last_error_at: None,
            }),
        )
            .into_response());
    }

    let handle = tokio::spawn(async move { run_library_scan(state.clone(), library, guard).await });
    match handle.await {
        Ok(Ok(dto)) => Ok((StatusCode::OK, Json(dto)).into_response()),
        Ok(Err(status)) => Err(status),
        Err(_) => Err(StatusCode::INTERNAL_SERVER_ERROR),
    }
}

#[allow(clippy::too_many_lines)] // One scan function branches per library kind (music, greek TV, memories, folder).
async fn run_library_scan(
    state: AppState,
    library: LibraryRecord,
    guard: ScanGuard,
) -> Result<ScanSummaryDto, StatusCode> {
    let library_id = guard.id().to_string();
    let registry = guard.registry().clone();

    let result: Result<ScanSummaryDto, StatusCode> = if library.kind == LibraryKind::Music {
        registry.set_progress(&library_id, 0, 1);
        let tracks = scan_music_library(&state.pool, &library)
            .await
            .map_err(|err| {
                registry.record_error(&library_id, err.to_string());
                StatusCode::INTERNAL_SERVER_ERROR
            })?;
        registry.set_progress(&library_id, 1, 1);
        Ok(ScanSummaryDto {
            files_seen: tracks,
            movies_upserted: 0,
            episodes_upserted: 0,
            tracks_upserted: tracks,
        })
    } else if library.kind == LibraryKind::GreekFreeTv {
        let pool = state.pool.clone();
        let provider = crate::greek_free_tv::default_greek_free_tv_provider();
        let poster_source: std::sync::Arc<dyn crate::greek_free_tv::GreekFreeTvSource> =
            std::sync::Arc::new(crate::greek_free_tv::ReqwestGreekFreeTvSource::new());
        registry.set_progress(&library_id, 0, 1);
        let upserted = crate::greek_free_tv::refresh_greek_free_tv_library(
            &pool,
            &library.id,
            &provider,
            Some(&state.posters),
            Some(&poster_source),
        )
        .await
        .map_err(|err| {
            guard.registry().record_error(&library_id, err.to_string());
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
        registry.set_progress(&library_id, 1, 1);
        Ok(ScanSummaryDto {
            files_seen: upserted,
            movies_upserted: 0,
            episodes_upserted: 0,
            tracks_upserted: 0,
        })
    } else if library.kind == LibraryKind::Memories {
        let pool = state.pool.clone();
        let progress_library_id = library_id.clone();
        let probe = state.probe.clone();
        let registry_for_progress = registry.clone();
        let on_progress = move |seen: u32, total: u32| {
            registry_for_progress.set_progress(&progress_library_id, seen, total);
        };
        let summary =
            scan_memories_library_for_record(&pool, &library, probe.as_ref(), Some(&on_progress))
                .await
                .map_err(|err| {
                    guard.registry().record_error(&library_id, err.to_string());
                    StatusCode::INTERNAL_SERVER_ERROR
                })?;
        Ok(ScanSummaryDto {
            files_seen: summary.files_seen,
            movies_upserted: 0,
            episodes_upserted: 0,
            tracks_upserted: 0,
        })
    } else {
        let scan_lib = ScanLibrary {
            id: library.id.clone(),
            kind: library.kind,
            path: library.path.clone(),
        };
        let pool = state.pool.clone();
        let progress_library_id = library_id.clone();
        let probe = Arc::new(LogProbe {
            inner: state.probe.clone(),
        });

        let handle = tokio::runtime::Handle::current();
        let summary = tokio::task::spawn_blocking(move || {
            handle.block_on(async move {
                let catalog = DbCatalog::new(&pool);
                let on_progress = move |seen: u32, total: u32| {
                    registry.set_progress(&progress_library_id, seen, total);
                };
                scan_library_with_progress(&catalog, &scan_lib, probe.as_ref(), Some(&on_progress))
                    .await
            })
        })
        .await
        .map_err(|join_err| {
            guard
                .registry()
                .record_error(&library_id, join_err.to_string());
            StatusCode::INTERNAL_SERVER_ERROR
        })?
        .map_err(|scan_err| {
            guard
                .registry()
                .record_error(&library_id, scan_err.to_string());
            StatusCode::INTERNAL_SERVER_ERROR
        })?;
        Ok(summary.into())
    };

    let dto = result?;
    persist_scan(&state.pool, &library_id, &dto).await?;

    let poster_state = state.clone();
    let poster_library_id = library_id.clone();
    tokio::spawn(async move {
        store_movie_posters(&poster_state, &poster_library_id).await;
        enrich_shows_from_tmdb(&poster_state, &poster_library_id).await;
        enrich_pegi_from_tmdb(&poster_state, &poster_library_id).await;
        prefetch_watch_providers_for_library(&poster_state, &poster_library_id).await;
    });

    Ok(dto)
}

async fn store_movie_posters(state: &AppState, library_id: &str) {
    let Ok(movies) = list_movies_for_library(&state.pool, library_id).await else {
        return;
    };
    for movie in movies {
        let needs_tmdb_id = movie.tmdb_id.is_none();
        let needs_poster = !state.posters.contains(&movie.id);
        if !needs_tmdb_id && !needs_poster {
            continue;
        }
        let year = movie.year.and_then(|year| u16::try_from(year).ok());
        let lookup = state
            .artwork
            .lookup_movie(&movie.title, year, needs_poster)
            .await;
        if needs_tmdb_id {
            if let Some(tmdb_id) = lookup.tmdb_id {
                if let Err(err) = set_movie_tmdb_id_if_null(&state.pool, &movie.id, tmdb_id).await {
                    log::warn!(
                        "failed to store movie tmdb_id during library scan: movie_id={} tmdb_id={tmdb_id} error={err}",
                        movie.id
                    );
                }
            }
        }
        if needs_poster {
            if let Some(bytes) = lookup.poster_bytes {
                state.posters.insert(movie.id, bytes);
            }
        }
    }
}

async fn enrich_pegi_from_tmdb(state: &AppState, library_id: &str) {
    let tmdb = state.tmdb.as_ref();
    let Ok(movies) = list_movies_for_library(&state.pool, library_id).await else {
        return;
    };
    for movie in &movies {
        if movie.pegi_age.is_some() {
            continue;
        }
        let Some(tmdb_id) = movie.tmdb_id else {
            continue;
        };
        if let Some(pegi) = tmdb.fetch_movie_pegi_age(tmdb_id).await {
            if let Err(err) = set_movie_pegi_age(&state.pool, &movie.id, Some(pegi)).await {
                log::warn!(
                    "failed to store movie pegi during library scan: movie_id={} error={err}",
                    movie.id
                );
            }
        }
    }
    let Ok(shows) = list_shows_for_library(&state.pool, library_id).await else {
        return;
    };
    for show in &shows {
        if show.pegi_age.is_some() {
            continue;
        }
        let Some(tmdb_id) = show.tmdb_id else {
            continue;
        };
        if let Some(pegi) = tmdb.fetch_show_pegi_age(tmdb_id).await {
            if let Err(err) = set_show_pegi_age(&state.pool, &show.id, Some(pegi)).await {
                log::warn!(
                    "failed to store show pegi during library scan: show_id={} error={err}",
                    show.id
                );
            }
        }
    }
}

async fn prefetch_watch_providers_for_library(state: &AppState, library_id: &str) {
    let Ok(movies) = list_movies_for_library(&state.pool, library_id).await else {
        return;
    };
    for movie in movies {
        if let Some(tmdb_id) = movie.tmdb_id {
            crate::watch_providers::prefetch_movie_watch_providers(state, &movie.id, tmdb_id).await;
        }
    }
    let Ok(shows) = list_shows_for_library(&state.pool, library_id).await else {
        return;
    };
    for show in shows {
        if let Some(tmdb_id) = show.tmdb_id {
            crate::watch_providers::prefetch_show_watch_providers(state, &show.id, tmdb_id).await;
        }
    }
}

async fn enrich_shows_from_tmdb(state: &AppState, library_id: &str) {
    let Ok(shows) = list_shows_for_library(&state.pool, library_id).await else {
        return;
    };
    for show in shows {
        let needs_tmdb_id = show.tmdb_id.is_none();
        let needs_poster = !state.posters.contains(&show.id);
        if needs_tmdb_id || needs_poster {
            let lookup = state.artwork.lookup_show(&show.title, needs_poster).await;
            if needs_tmdb_id {
                if let Some(tmdb_id) = lookup.tmdb_id {
                    if let Err(err) = set_show_tmdb_id_if_null(&state.pool, &show.id, tmdb_id).await
                    {
                        log::warn!(
                            "failed to store show tmdb_id during library scan: show_id={} tmdb_id={tmdb_id} error={err}",
                            show.id
                        );
                    }
                }
            }
            if needs_poster {
                if let Some(bytes) = lookup.poster_bytes {
                    state.posters.insert(show.id.clone(), bytes);
                }
            }
        }
        let Ok(Some(current)) = get_show_in_library(&state.pool, &show.id).await else {
            continue;
        };
        if current.tmdb_id.is_some() {
            sync_show_episodes_from_tmdb(&state.pool, state.tmdb.as_ref(), &current).await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scan_summary_dto_serializes_camel_case() {
        let dto = ScanSummaryDto {
            files_seen: 2,
            movies_upserted: 1,
            episodes_upserted: 0,
            tracks_upserted: 0,
        };
        let json = serde_json::to_value(dto).expect("json");
        assert_eq!(json["filesSeen"], 2);
        assert_eq!(json["moviesUpserted"], 1);
    }
}
