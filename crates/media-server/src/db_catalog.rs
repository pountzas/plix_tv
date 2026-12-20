use media_core::ProbeResult;
use media_core::{
    Catalog, CatalogEpisode, CatalogError, CatalogMediaFile, CatalogMovie, CatalogSeason,
    CatalogShow,
};
use media_db::{
    replace_streams_for_file, upsert_media_file, upsert_movie, upsert_show_tree, EpisodeRecord,
    MediaFileRecord, MovieRecord, SeasonRecord, ShowRecord,
};
use sqlx::SqlitePool;

pub struct DbCatalog<'a> {
    pool: &'a SqlitePool,
}

impl<'a> DbCatalog<'a> {
    pub fn new(pool: &'a SqlitePool) -> Self {
        Self { pool }
    }
}

impl Catalog for DbCatalog<'_> {
    async fn upsert_movie(&self, movie: &CatalogMovie) -> Result<(), CatalogError> {
        upsert_movie(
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
        upsert_show_tree(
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
        upsert_media_file(
            self.pool,
            &MediaFileRecord {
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
        replace_streams_for_file(self.pool, media_file_id, probe)
            .await
            .map_err(|e| CatalogError::Message(e.to_string()))
    }
}
