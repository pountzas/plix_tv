#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use std::path::PathBuf;

use media_core::{
    scan_library, stable_episode_id, stable_media_file_id, stable_movie_id, stable_season_id,
    stable_show_id, AudioStream, Catalog, CatalogEpisode, CatalogError, CatalogMediaFile,
    CatalogMovie, CatalogSeason, CatalogShow, FakeProbe, LibraryKind, Probe, ProbeError,
    ProbeResult, ScanLibrary, SubtitleStream, VideoStream,
};
use media_db::{
    get_episode, get_media_info, get_movie, get_season, get_show, insert_library,
    list_movie_media_file_versions, EpisodeRecord, LibraryRecord, MovieRecord, SeasonRecord,
    ShowRecord,
};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use std::path::Path;

async fn temp_pool() -> SqlitePool {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);

    let options = SqliteConnectOptions::new()
        .filename(&db_path)
        .create_if_missing(true);
    let pool = SqlitePool::connect_with(options)
        .await
        .expect("connect sqlite");
    sqlx::migrate!("../media-db/migrations")
        .run(&pool)
        .await
        .expect("migrate");
    pool
}

fn fixtures_lib() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/lib")
}

struct DbCatalog<'a> {
    pool: &'a SqlitePool,
}

impl Catalog for DbCatalog<'_> {
    async fn upsert_movie(&self, movie: &CatalogMovie) -> Result<(), CatalogError> {
        media_db::upsert_movie(
            self.pool,
            &MovieRecord {
                id: movie.id.clone(),
                library_id: movie.library_id.clone(),
                title: movie.title.clone(),
                year: movie.year,
                tmdb_id: None,
                pegi_age: None,
            },
        )
        .await
        .map_err(|e| CatalogError::Message(e.to_string()))
    }

    async fn upsert_show_tree(
        &self,
        show: &CatalogShow,
        season: &CatalogSeason,
        episode: &CatalogEpisode,
    ) -> Result<(), CatalogError> {
        media_db::upsert_show_tree(
            self.pool,
            &ShowRecord {
                id: show.id.clone(),
                library_id: show.library_id.clone(),
                title: show.title.clone(),
                tmdb_id: None,
                pegi_age: None,
            },
            &SeasonRecord {
                id: season.id.clone(),
                show_id: season.show_id.clone(),
                season_number: season.season_number,
            },
            &EpisodeRecord {
                id: episode.id.clone(),
                season_id: episode.season_id.clone(),
                episode_number: episode.episode_number,
                title: episode.title.clone(),
            },
        )
        .await
        .map_err(|e| CatalogError::Message(e.to_string()))
    }

    async fn upsert_media_file(&self, file: &CatalogMediaFile) -> Result<(), CatalogError> {
        media_db::upsert_media_file(
            self.pool,
            &media_db::MediaFileRecord {
                id: file.id.clone(),
                library_id: file.library_id.clone(),
                path: file.path.clone(),
                movie_id: file.movie_id.clone(),
                episode_id: file.episode_id.clone(),
                edition: file.edition.clone(),
            },
        )
        .await
        .map_err(|e| CatalogError::Message(e.to_string()))
    }

    async fn replace_media_probe(
        &self,
        media_file_id: &str,
        probe: &ProbeResult,
    ) -> Result<(), CatalogError> {
        media_db::replace_streams_for_file(self.pool, media_file_id, probe)
            .await
            .map_err(|e| CatalogError::Message(e.to_string()))
    }
}

fn heat_probe() -> FakeProbe {
    FakeProbe::new(ProbeResult {
        container: "mkv".to_string(),
        duration_ms: Some(10_200_000),
        video: vec![VideoStream {
            index: 0,
            codec: "h264".to_string(),
            width: Some(1920),
            height: Some(1080),
        }],
        audio: vec![AudioStream {
            index: 1,
            codec: "ac3".to_string(),
            language: Some("eng".to_string()),
            channels: Some(6),
        }],
        subtitles: vec![SubtitleStream {
            index: 2,
            codec: "subrip".to_string(),
            language: Some("ell".to_string()),
        }],
    })
}

struct FailingProbe;

impl Probe for FailingProbe {
    fn probe(&self, _path: &Path) -> Result<ProbeResult, ProbeError> {
        Err(ProbeError::Ffprobe("broken".to_string()))
    }
}

#[tokio::test]
async fn scan_movies_library_upserts_heat() {
    let pool = temp_pool().await;
    let movies_path = fixtures_lib().join("Movies");
    let library = LibraryRecord {
        id: "lib-movies".to_string(),
        name: "Movies".to_string(),
        kind: LibraryKind::Movies,
        path: movies_path.to_string_lossy().into_owned(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let catalog = DbCatalog { pool: &pool };
    let scan_lib = ScanLibrary {
        id: library.id.clone(),
        kind: library.kind,
        path: library.path.clone(),
    };
    let summary = scan_library(&catalog, &scan_lib, &heat_probe())
        .await
        .expect("scan");

    assert_eq!(summary.movies_upserted, 1);
    let movie_id = stable_movie_id(&library.id, "Heat", Some(1995));
    let got = get_movie(&pool, &movie_id).await.expect("get movie");
    let library_id = library.id.clone();
    assert_eq!(
        got,
        Some(MovieRecord {
            id: movie_id.clone(),
            library_id: library.id,
            title: "Heat".to_string(),
            year: Some(1995),
            tmdb_id: None,
            pegi_age: None,
        })
    );

    let heat_path = movies_path.join("Heat (1995).mkv");
    let file_id = stable_media_file_id(&library_id, &heat_path.to_string_lossy());
    let file_path: String = sqlx::query_scalar("SELECT path FROM media_files WHERE id = ?")
        .bind(&file_id)
        .fetch_one(&pool)
        .await
        .expect("media_files row");
    assert!(
        file_path.ends_with("Heat (1995).mkv"),
        "unexpected path: {file_path}"
    );

    let info = get_media_info(&pool, &file_id)
        .await
        .expect("get media info")
        .expect("media info");
    assert_eq!(info.duration_ms, Some(10_200_000));
    assert_eq!(info.video.len(), 1);
    assert_eq!(info.audio[0].channels, Some(6));
}

#[tokio::test]
async fn scan_movies_library_upserts_yify_style_scene_release() {
    let dir = tempfile::tempdir().expect("tempdir");
    let movies_path = dir.path().to_path_buf();
    std::fs::write(
        movies_path.join("Movie.Name.2019.1080p.BluRay.x264-[YTS.MX].mp4"),
        b"placeholder",
    )
    .expect("write yify file");

    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-movies-yify".to_string(),
        name: "Movies".to_string(),
        kind: LibraryKind::Movies,
        path: movies_path.to_string_lossy().into_owned(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let catalog = DbCatalog { pool: &pool };
    let scan_lib = ScanLibrary {
        id: library.id.clone(),
        kind: library.kind,
        path: library.path.clone(),
    };
    let summary = scan_library(&catalog, &scan_lib, &heat_probe())
        .await
        .expect("scan");

    assert_eq!(summary.movies_upserted, 1);
    let movie_id = stable_movie_id(&library.id, "Movie Name", Some(2019));
    let got = get_movie(&pool, &movie_id).await.expect("get movie");
    assert_eq!(
        got,
        Some(MovieRecord {
            id: movie_id,
            library_id: library.id,
            title: "Movie Name".to_string(),
            year: Some(2019),
            tmdb_id: None,
            pegi_age: None,
        })
    );
}

#[tokio::test]
async fn scan_still_lists_movie_when_probe_fails() {
    let pool = temp_pool().await;
    let movies_path = fixtures_lib().join("Movies");
    let library = LibraryRecord {
        id: "lib-movies".to_string(),
        name: "Movies".to_string(),
        kind: LibraryKind::Movies,
        path: movies_path.to_string_lossy().into_owned(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let catalog = DbCatalog { pool: &pool };
    let scan_lib = ScanLibrary {
        id: library.id.clone(),
        kind: library.kind,
        path: library.path.clone(),
    };
    scan_library(&catalog, &scan_lib, &FailingProbe)
        .await
        .expect("scan must not fail when probe fails");

    let heat_path = movies_path.join("Heat (1995).mkv");
    let file_id = stable_media_file_id(&library.id, &heat_path.to_string_lossy());
    let info = get_media_info(&pool, &file_id)
        .await
        .expect("get media info")
        .expect("media info");
    assert_eq!(info.duration_ms, None);
    assert_eq!(info.video.len(), 0);
}

#[tokio::test]
async fn scan_tv_library_upserts_the_bear_s02e04() {
    let pool = temp_pool().await;
    let shows_path = fixtures_lib().join("Shows");
    let library = LibraryRecord {
        id: "lib-tv".to_string(),
        name: "TV".to_string(),
        kind: LibraryKind::Tv,
        path: shows_path.to_string_lossy().into_owned(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let catalog = DbCatalog { pool: &pool };
    let scan_lib = ScanLibrary {
        id: library.id.clone(),
        kind: library.kind,
        path: library.path.clone(),
    };
    let summary = scan_library(&catalog, &scan_lib, &heat_probe())
        .await
        .expect("scan");

    assert_eq!(summary.episodes_upserted, 1);
    let show_id = stable_show_id(&library.id, "The Bear");
    let season_id = stable_season_id(&show_id, 2);
    let episode_id = stable_episode_id(&season_id, 4);

    assert_eq!(
        get_show(&pool, &show_id).await.expect("get show"),
        Some(ShowRecord {
            id: show_id.clone(),
            library_id: library.id,
            title: "The Bear".to_string(),
            tmdb_id: None,
            pegi_age: None,
        })
    );
    assert_eq!(
        get_season(&pool, &season_id).await.expect("get season"),
        Some(SeasonRecord {
            id: season_id.clone(),
            show_id,
            season_number: 2,
        })
    );
    assert_eq!(
        get_episode(&pool, &episode_id).await.expect("get episode"),
        Some(EpisodeRecord {
            id: episode_id,
            season_id,
            episode_number: 4,
            title: None,
        })
    );
}

#[tokio::test]
async fn scan_two_movie_files_same_title_keeps_both_rows() {
    let dir = tempfile::tempdir().expect("tempdir");
    let movies_path = dir.path().to_path_buf();
    let path_1080 = movies_path.join("Heat (1995) 1080p.mkv");
    let path_2160 = movies_path.join("Heat (1995) 2160p.mkv");
    std::fs::write(&path_1080, b"v1").expect("write");
    std::fs::write(&path_2160, b"v2").expect("write");

    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-dual".to_string(),
        name: "Movies".to_string(),
        kind: LibraryKind::Movies,
        path: movies_path.to_string_lossy().into_owned(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let catalog = DbCatalog { pool: &pool };
    let scan_lib = ScanLibrary {
        id: library.id.clone(),
        kind: library.kind,
        path: library.path.clone(),
    };
    let summary = scan_library(&catalog, &scan_lib, &heat_probe())
        .await
        .expect("scan");
    assert_eq!(summary.movies_upserted, 2);

    let movie_id = stable_movie_id(&library.id, "Heat", Some(1995));
    let versions = list_movie_media_file_versions(&pool, &movie_id)
        .await
        .expect("versions");
    assert_eq!(versions.len(), 2);
    assert_ne!(versions[0].id, movie_id);
    assert_ne!(versions[1].id, movie_id);
}
