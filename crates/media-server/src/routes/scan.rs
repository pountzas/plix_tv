use std::path::Path;
use std::sync::Arc;

use axum::extract::{Extension, Path as AxumPath, State};
use axum::http::StatusCode;
use axum::Json;
use media_core::{
    scan_library, LibraryKind, Probe, ProbeError, ProbeResult, ScanLibrary, ScanSummary,
};
use media_db::{get_library, list_movies, list_shows, scan_music_library};
use serde::Serialize;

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

pub async fn scan_library_handler(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    AxumPath(library_id): AxumPath<String>,
) -> Result<Json<ScanSummaryDto>, StatusCode> {
    require_trusted_local(trusted)?;
    let Some(library) = get_library(&state.pool, &library_id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    else {
        return Err(StatusCode::NOT_FOUND);
    };

    if library.kind == LibraryKind::Music {
        let tracks = scan_music_library(&state.pool, &library)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        return Ok(Json(ScanSummaryDto {
            files_seen: tracks,
            movies_upserted: 0,
            episodes_upserted: 0,
            tracks_upserted: tracks,
        }));
    }

    let scan_lib = ScanLibrary {
        id: library.id.clone(),
        kind: library.kind,
        path: library.path.clone(),
    };
    let pool = state.pool.clone();
    let probe = Arc::new(LogProbe {
        inner: state.probe.clone(),
    });

    let handle = tokio::runtime::Handle::current();
    let summary = tokio::task::spawn_blocking(move || {
        handle.block_on(async move {
            let catalog = DbCatalog::new(&pool);
            scan_library(&catalog, &scan_lib, probe.as_ref()).await
        })
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let poster_state = state.clone();
    let library_id = library.id.clone();
    tokio::spawn(async move {
        store_movie_posters(&poster_state, &library_id).await;
        store_show_posters(&poster_state, &library_id).await;
    });

    Ok(Json(summary.into()))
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
