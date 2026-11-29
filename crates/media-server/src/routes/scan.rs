use std::path::Path;
use std::sync::Arc;

use axum::extract::{Extension, Path as AxumPath, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use media_core::{
    count_video_files, scan_library_with_progress, LibraryKind, Probe, ProbeError, ProbeResult,
    ScanLibrary, ScanSummary,
};
use media_db::{
    get_library, get_library_scan, list_movies, list_shows, scan_music_library,
    upsert_library_scan, LibraryRecord, LibraryScanRecord,
};
use serde::{Deserialize, Serialize};
use time::format_description::well_known::Rfc3339;
use time::OffsetDateTime;

use crate::auth::{require_trusted_local, TrustedLocal};
use crate::db_catalog::DbCatalog;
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
                eprintln!(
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
        }));
    }

    let last = get_library_scan(&state.pool, &library_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(LibraryScanStatusDto {
        state: ScanStateDto::Idle,
        files_seen: 0,
        files_total: 0,
        started_at: None,
        finished_at: last.as_ref().map(|row| row.finished_at.clone()),
        last_summary: last.as_ref().map(record_to_summary),
    }))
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

    if !state.library_scans.try_begin(&library_id) {
        return Err(StatusCode::CONFLICT);
    }

    if library.kind != LibraryKind::Music {
        if let Ok(files_total) = count_video_files(Path::new(&library.path)) {
            state
                .library_scans
                .set_progress(&library_id, 0, files_total);
        }
    }

    if query.is_async {
        let run_state = state.clone();
        let run_library = library.clone();
        let library_id_for_status = library_id.clone();
        tokio::spawn(async move {
            let _ = run_library_scan(&run_state, &run_library).await;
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
            }),
        )
            .into_response());
    }

    match run_library_scan(&state, &library).await {
        Ok(dto) => Ok((StatusCode::OK, Json(dto)).into_response()),
        Err(status) => Err(status),
    }
}

async fn run_library_scan(
    state: &AppState,
    library: &LibraryRecord,
) -> Result<ScanSummaryDto, StatusCode> {
    let library_id = library.id.clone();
    let result = if library.kind == LibraryKind::Music {
        state.library_scans.set_progress(&library_id, 0, 1);
        let tracks = scan_music_library(&state.pool, library)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        state.library_scans.set_progress(&library_id, 1, 1);
        Ok(ScanSummaryDto {
            files_seen: tracks,
            movies_upserted: 0,
            episodes_upserted: 0,
            tracks_upserted: tracks,
        })
    } else {
        let scan_lib = ScanLibrary {
            id: library.id.clone(),
            kind: library.kind,
            path: library.path.clone(),
        };
        let files_total = count_video_files(Path::new(&library.path))
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        state
            .library_scans
            .set_progress(&library_id, 0, files_total);
        let pool = state.pool.clone();
        let registry = state.library_scans.clone();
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
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        Ok(summary.into())
    };

    let poster_state = state.clone();
    let poster_library_id = library_id.clone();
    match result {
        Ok(dto) => {
            persist_scan(&state.pool, &library_id, &dto).await?;
            state.library_scans.finish(&library_id);
            tokio::spawn(async move {
                store_movie_posters(&poster_state, &poster_library_id).await;
                store_show_posters(&poster_state, &poster_library_id).await;
            });
            Ok(dto)
        }
        Err(status) => {
            state.library_scans.finish(&library_id);
            Err(status)
        }
    }
}

async fn store_movie_posters(state: &AppState, library_id: &str) {
    let Ok(movies) = list_movies(&state.pool).await else {
        return;
    };
    for movie in movies
        .into_iter()
        .filter(|movie| movie.library_id == library_id)
    {
        if state.posters.contains(&movie.id) {
            continue;
        }
        let year = movie.year.and_then(|year| u16::try_from(year).ok());
        let Some(bytes) = state.artwork.poster_bytes(&movie.title, year).await else {
            continue;
        };
        state.posters.insert(movie.id, bytes);
    }
}

async fn store_show_posters(state: &AppState, library_id: &str) {
    let Ok(shows) = list_shows(&state.pool).await else {
        return;
    };
    for show in shows
        .into_iter()
        .filter(|show| show.library_id == library_id)
    {
        if state.posters.contains(&show.id) {
            continue;
        }
        let Some(bytes) = state.artwork.show_poster_bytes(&show.title).await else {
            continue;
        };
        state.posters.insert(show.id, bytes);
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
