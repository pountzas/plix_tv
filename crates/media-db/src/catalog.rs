use sqlx::SqlitePool;

use crate::error::DbError;

type MovieRow = (
    String,
    String,
    String,
    Option<i32>,
    Option<i32>,
    Option<i32>,
);
type ShowRow = (String, String, String, Option<i32>, Option<i32>);

fn movie_from_row(row: MovieRow) -> MovieRecord {
    let (id, library_id, title, year, tmdb_id, pegi_age) = row;
    MovieRecord {
        id,
        library_id,
        title,
        year,
        tmdb_id,
        pegi_age,
    }
}

fn show_from_row(row: ShowRow) -> ShowRecord {
    let (id, library_id, title, tmdb_id, pegi_age) = row;
    ShowRecord {
        id,
        library_id,
        title,
        tmdb_id,
        pegi_age,
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MovieRecord {
    pub id: String,
    pub library_id: String,
    pub title: String,
    pub year: Option<i32>,
    pub tmdb_id: Option<i32>,
    pub pegi_age: Option<i32>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ShowRecord {
    pub id: String,
    pub library_id: String,
    pub title: String,
    pub tmdb_id: Option<i32>,
    pub pegi_age: Option<i32>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SeasonRecord {
    pub id: String,
    pub show_id: String,
    pub season_number: i32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EpisodeRecord {
    pub id: String,
    pub season_id: String,
    pub episode_number: i32,
    pub title: Option<String>,
}

/// One episode row for `GET /api/shows/{id}/episodes`, including its season number.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ShowEpisodeRecord {
    pub id: String,
    pub season_number: i32,
    pub episode_number: i32,
    pub title: Option<String>,
    pub missing: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MediaFileRecord {
    pub id: String,
    pub library_id: String,
    pub path: String,
    pub movie_id: Option<String>,
    pub episode_id: Option<String>,
    pub edition: Option<String>,
}

pub async fn upsert_media_file(pool: &SqlitePool, file: &MediaFileRecord) -> Result<(), DbError> {
    sqlx::query(
        "INSERT INTO media_files (id, library_id, path, movie_id, episode_id, edition)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT(library_id, path) DO UPDATE SET
           movie_id = excluded.movie_id,
           episode_id = excluded.episode_id,
           edition = excluded.edition",
    )
    .bind(&file.id)
    .bind(&file.library_id)
    .bind(&file.path)
    .bind(&file.movie_id)
    .bind(&file.episode_id)
    .bind(&file.edition)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn upsert_movie(pool: &SqlitePool, movie: &MovieRecord) -> Result<(), DbError> {
    sqlx::query(
        "INSERT INTO movies (id, library_id, title, year, tmdb_id) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT(id) DO UPDATE SET
           library_id = excluded.library_id,
           title = excluded.title,
           year = excluded.year",
    )
    .bind(&movie.id)
    .bind(&movie.library_id)
    .bind(&movie.title)
    .bind(movie.year)
    .bind(movie.tmdb_id)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn set_movie_tmdb_id_if_null(
    pool: &SqlitePool,
    movie_id: &str,
    tmdb_id: i32,
) -> Result<bool, DbError> {
    let result = sqlx::query("UPDATE movies SET tmdb_id = $1 WHERE id = $2 AND tmdb_id IS NULL")
        .bind(tmdb_id)
        .bind(movie_id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn set_show_tmdb_id_if_null(
    pool: &SqlitePool,
    show_id: &str,
    tmdb_id: i32,
) -> Result<bool, DbError> {
    let result = sqlx::query("UPDATE shows SET tmdb_id = $1 WHERE id = $2 AND tmdb_id IS NULL")
        .bind(tmdb_id)
        .bind(show_id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn set_movie_pegi_age(
    pool: &SqlitePool,
    movie_id: &str,
    pegi_age: Option<i32>,
) -> Result<(), DbError> {
    sqlx::query("UPDATE movies SET pegi_age = $1 WHERE id = $2")
        .bind(pegi_age)
        .bind(movie_id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn set_show_pegi_age(
    pool: &SqlitePool,
    show_id: &str,
    pegi_age: Option<i32>,
) -> Result<(), DbError> {
    sqlx::query("UPDATE shows SET pegi_age = $1 WHERE id = $2")
        .bind(pegi_age)
        .bind(show_id)
        .execute(pool)
        .await?;
    Ok(())
}

/// PEGI for playback: `None` = unknown media id, `Some(None)` = unrated, `Some(Some(n))` = rated.
pub async fn pegi_for_playback_media_id(
    pool: &SqlitePool,
    media_id: &str,
) -> Result<Option<Option<i32>>, DbError> {
    if let Some(movie) = get_movie(pool, media_id).await? {
        return Ok(Some(movie.pegi_age));
    }

    let file_movie: Option<Option<i32>> = sqlx::query_scalar(
        "SELECT m.pegi_age FROM media_files mf
         INNER JOIN movies m ON m.id = mf.movie_id
         INNER JOIN libraries l ON l.id = m.library_id AND l.hidden = 0
         WHERE mf.id = $1",
    )
    .bind(media_id)
    .fetch_optional(pool)
    .await?;
    if file_movie.is_some() {
        return Ok(file_movie);
    }

    let episode_show: Option<Option<i32>> = sqlx::query_scalar(
        "SELECT sh.pegi_age FROM episodes e
         INNER JOIN seasons s ON s.id = e.season_id
         INNER JOIN shows sh ON sh.id = s.show_id
         INNER JOIN libraries l ON l.id = sh.library_id AND l.hidden = 0
         WHERE e.id = $1",
    )
    .bind(media_id)
    .fetch_optional(pool)
    .await?;
    if episode_show.is_some() {
        return Ok(episode_show);
    }

    let file_episode: Option<Option<i32>> = sqlx::query_scalar(
        "SELECT sh.pegi_age FROM media_files mf
         INNER JOIN episodes e ON e.id = mf.episode_id
         INNER JOIN seasons s ON s.id = e.season_id
         INNER JOIN shows sh ON sh.id = s.show_id
         INNER JOIN libraries l ON l.id = sh.library_id AND l.hidden = 0
         WHERE mf.id = $1",
    )
    .bind(media_id)
    .fetch_optional(pool)
    .await?;
    if file_episode.is_some() {
        return Ok(file_episode);
    }

    Ok(None)
}

pub async fn get_movie(pool: &SqlitePool, id: &str) -> Result<Option<MovieRecord>, DbError> {
    let row: Option<MovieRow> = sqlx::query_as(
        "SELECT m.id, m.library_id, m.title, m.year, m.tmdb_id, m.pegi_age
         FROM movies m
         INNER JOIN libraries l ON l.id = m.library_id AND l.hidden = 0
         WHERE m.id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(movie_from_row))
}

pub async fn list_movies(pool: &SqlitePool) -> Result<Vec<MovieRecord>, DbError> {
    let rows: Vec<MovieRow> = sqlx::query_as(
        "SELECT m.id, m.library_id, m.title, m.year, m.tmdb_id, m.pegi_age
         FROM movies m
         INNER JOIN libraries l ON l.id = m.library_id AND l.hidden = 0
         ORDER BY m.title",
    )
    .fetch_all(pool)
    .await?;

    Ok(rows.into_iter().map(movie_from_row).collect())
}

pub async fn upsert_tmdb_episode_placeholder(
    pool: &SqlitePool,
    show: &ShowRecord,
    season: &SeasonRecord,
    episode: &EpisodeRecord,
) -> Result<(), DbError> {
    let mut tx = pool.begin().await?;

    sqlx::query(
        "INSERT INTO shows (id, library_id, title, tmdb_id) VALUES ($1, $2, $3, $4)
         ON CONFLICT(id) DO UPDATE SET
           library_id = excluded.library_id,
           title = excluded.title",
    )
    .bind(&show.id)
    .bind(&show.library_id)
    .bind(&show.title)
    .bind(show.tmdb_id)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO seasons (id, show_id, season_number) VALUES ($1, $2, $3)
         ON CONFLICT(id) DO UPDATE SET
           show_id = excluded.show_id,
           season_number = excluded.season_number",
    )
    .bind(&season.id)
    .bind(&season.show_id)
    .bind(season.season_number)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO episodes (id, season_id, episode_number, title) VALUES ($1, $2, $3, $4)
         ON CONFLICT(id) DO UPDATE SET
           season_id = excluded.season_id,
           episode_number = excluded.episode_number,
           title = COALESCE(episodes.title, excluded.title)",
    )
    .bind(&episode.id)
    .bind(&episode.season_id)
    .bind(episode.episode_number)
    .bind(&episode.title)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

pub async fn episode_has_media_file(pool: &SqlitePool, episode_id: &str) -> Result<bool, DbError> {
    let row: Option<(i64,)> =
        sqlx::query_as("SELECT 1 FROM media_files WHERE episode_id = $1 LIMIT 1")
            .bind(episode_id)
            .fetch_optional(pool)
            .await?;
    Ok(row.is_some())
}

pub async fn episode_has_visible_media_file(
    pool: &SqlitePool,
    episode_id: &str,
) -> Result<bool, DbError> {
    let row: Option<(i64,)> = sqlx::query_as(
        "SELECT 1 FROM media_files mf
         INNER JOIN libraries l ON l.id = mf.library_id AND l.hidden = 0
         WHERE mf.episode_id = $1
         LIMIT 1",
    )
    .bind(episode_id)
    .fetch_optional(pool)
    .await?;
    Ok(row.is_some())
}

pub async fn list_movies_for_library(
    pool: &SqlitePool,
    library_id: &str,
) -> Result<Vec<MovieRecord>, DbError> {
    let rows: Vec<MovieRow> = sqlx::query_as(
        "SELECT id, library_id, title, year, tmdb_id, pegi_age FROM movies WHERE library_id = $1 ORDER BY title",
    )
    .bind(library_id)
    .fetch_all(pool)
    .await?;

    Ok(rows.into_iter().map(movie_from_row).collect())
}

pub async fn list_shows_for_library(
    pool: &SqlitePool,
    library_id: &str,
) -> Result<Vec<ShowRecord>, DbError> {
    let rows: Vec<ShowRow> = sqlx::query_as(
        "SELECT id, library_id, title, tmdb_id, pegi_age FROM shows WHERE library_id = $1 ORDER BY title, id",
    )
    .bind(library_id)
    .fetch_all(pool)
    .await?;

    Ok(rows.into_iter().map(show_from_row).collect())
}

pub async fn get_show_in_library(
    pool: &SqlitePool,
    id: &str,
) -> Result<Option<ShowRecord>, DbError> {
    let row: Option<ShowRow> =
        sqlx::query_as("SELECT id, library_id, title, tmdb_id, pegi_age FROM shows WHERE id = $1")
            .bind(id)
            .fetch_optional(pool)
            .await?;

    Ok(row.map(show_from_row))
}

pub async fn upsert_show_tree(
    pool: &SqlitePool,
    show: &ShowRecord,
    season: &SeasonRecord,
    episode: &EpisodeRecord,
) -> Result<(), DbError> {
    let mut tx = pool.begin().await?;

    sqlx::query(
        "INSERT INTO shows (id, library_id, title, tmdb_id) VALUES ($1, $2, $3, $4)
         ON CONFLICT(id) DO UPDATE SET
           library_id = excluded.library_id,
           title = excluded.title",
    )
    .bind(&show.id)
    .bind(&show.library_id)
    .bind(&show.title)
    .bind(show.tmdb_id)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO seasons (id, show_id, season_number) VALUES ($1, $2, $3)
         ON CONFLICT(id) DO UPDATE SET
           show_id = excluded.show_id,
           season_number = excluded.season_number",
    )
    .bind(&season.id)
    .bind(&season.show_id)
    .bind(season.season_number)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO episodes (id, season_id, episode_number, title) VALUES ($1, $2, $3, $4)
         ON CONFLICT(id) DO UPDATE SET
           season_id = excluded.season_id,
           episode_number = excluded.episode_number,
           title = excluded.title",
    )
    .bind(&episode.id)
    .bind(&episode.season_id)
    .bind(episode.episode_number)
    .bind(&episode.title)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

pub async fn list_episodes_for_show(
    pool: &SqlitePool,
    show_id: &str,
) -> Result<Vec<ShowEpisodeRecord>, DbError> {
    let rows: Vec<(String, i32, i32, Option<String>, i64)> = sqlx::query_as(
        "SELECT e.id, s.season_number, e.episode_number, e.title,
                CASE WHEN EXISTS (
                  SELECT 1 FROM media_files mf WHERE mf.episode_id = e.id
                ) THEN 0 ELSE 1 END AS missing
         FROM episodes e
         INNER JOIN seasons s ON s.id = e.season_id
         WHERE s.show_id = $1
         ORDER BY s.season_number, e.episode_number",
    )
    .bind(show_id)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(
            |(id, season_number, episode_number, title, missing)| ShowEpisodeRecord {
                id,
                season_number,
                episode_number,
                title,
                missing: missing != 0,
            },
        )
        .collect())
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ShowAggregateCounts {
    pub show_id: String,
    pub season_count: i32,
    /// Episodes with a playable media file on disk.
    pub episode_count: i32,
    /// All episode rows for the show, including TMDB placeholders without files.
    pub expected_episode_count: i32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SeasonEpisodeCount {
    pub season_number: i32,
    /// Episodes with a playable media file on disk.
    pub episode_count: i32,
    /// All episode rows for the season, including TMDB placeholders without files.
    pub expected_episode_count: i32,
}

pub async fn list_all_show_aggregate_counts(
    pool: &SqlitePool,
) -> Result<Vec<ShowAggregateCounts>, DbError> {
    let rows: Vec<(String, i64, i64, i64)> = sqlx::query_as(
        "SELECT sh.id,
                COUNT(DISTINCT se.id) AS season_count,
                COUNT(DISTINCT mf.episode_id) AS episode_count,
                COUNT(DISTINCT ep.id) AS expected_episode_count
         FROM shows sh
         INNER JOIN libraries l ON l.id = sh.library_id AND l.hidden = 0
         LEFT JOIN seasons se ON se.show_id = sh.id
         LEFT JOIN episodes ep ON ep.season_id = se.id
         LEFT JOIN media_files mf ON mf.episode_id = ep.id
         GROUP BY sh.id",
    )
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(
            |(show_id, season_count, episode_count, expected_episode_count)| ShowAggregateCounts {
                show_id,
                season_count: i32::try_from(season_count).unwrap_or(i32::MAX),
                episode_count: i32::try_from(episode_count).unwrap_or(i32::MAX),
                expected_episode_count: i32::try_from(expected_episode_count).unwrap_or(i32::MAX),
            },
        )
        .collect())
}

pub async fn list_season_episode_counts_for_show(
    pool: &SqlitePool,
    show_id: &str,
) -> Result<Vec<SeasonEpisodeCount>, DbError> {
    let rows: Vec<(i32, i64, i64)> = sqlx::query_as(
        "SELECT se.season_number,
                COUNT(DISTINCT mf.episode_id) AS episode_count,
                COUNT(DISTINCT ep.id) AS expected_episode_count
         FROM seasons se
         LEFT JOIN episodes ep ON ep.season_id = se.id
         LEFT JOIN media_files mf ON mf.episode_id = ep.id
         WHERE se.show_id = $1
         GROUP BY se.season_number
         ORDER BY se.season_number",
    )
    .bind(show_id)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(
            |(season_number, episode_count, expected_episode_count)| SeasonEpisodeCount {
                season_number,
                episode_count: i32::try_from(episode_count).unwrap_or(i32::MAX),
                expected_episode_count: i32::try_from(expected_episode_count).unwrap_or(i32::MAX),
            },
        )
        .collect())
}

pub async fn list_shows(pool: &SqlitePool) -> Result<Vec<ShowRecord>, DbError> {
    let rows: Vec<ShowRow> = sqlx::query_as(
        "SELECT sh.id, sh.library_id, sh.title, sh.tmdb_id, sh.pegi_age
         FROM shows sh
         INNER JOIN libraries l ON l.id = sh.library_id AND l.hidden = 0
         ORDER BY sh.title, sh.id",
    )
    .fetch_all(pool)
    .await?;

    Ok(rows.into_iter().map(show_from_row).collect())
}

pub async fn get_show(pool: &SqlitePool, id: &str) -> Result<Option<ShowRecord>, DbError> {
    let row: Option<ShowRow> = sqlx::query_as(
        "SELECT sh.id, sh.library_id, sh.title, sh.tmdb_id, sh.pegi_age
         FROM shows sh
         INNER JOIN libraries l ON l.id = sh.library_id AND l.hidden = 0
         WHERE sh.id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(show_from_row))
}

pub async fn get_season(pool: &SqlitePool, id: &str) -> Result<Option<SeasonRecord>, DbError> {
    let row: Option<(String, String, i32)> =
        sqlx::query_as("SELECT id, show_id, season_number FROM seasons WHERE id = $1")
            .bind(id)
            .fetch_optional(pool)
            .await?;

    Ok(row.map(|(id, show_id, season_number)| SeasonRecord {
        id,
        show_id,
        season_number,
    }))
}

pub async fn get_next_episode(
    pool: &SqlitePool,
    episode_id: &str,
) -> Result<Option<ShowEpisodeRecord>, DbError> {
    let Some(current) = get_episode(pool, episode_id).await? else {
        return Ok(None);
    };
    let Some(season) = get_season(pool, &current.season_id).await? else {
        return Ok(None);
    };
    let row: Option<(String, i32, i32, Option<String>)> = sqlx::query_as(
        "SELECT e.id, s.season_number, e.episode_number, e.title
         FROM episodes e
         INNER JOIN seasons s ON s.id = e.season_id
         INNER JOIN shows sh ON sh.id = s.show_id
         INNER JOIN libraries l ON l.id = sh.library_id AND l.hidden = 0
         INNER JOIN media_files mf ON mf.episode_id = e.id
         WHERE s.show_id = $1
           AND (
             s.season_number > $2
             OR (s.season_number = $2 AND e.episode_number > $3)
           )
         ORDER BY s.season_number, e.episode_number
         LIMIT 1",
    )
    .bind(&season.show_id)
    .bind(season.season_number)
    .bind(current.episode_number)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(
        |(id, season_number, episode_number, title)| ShowEpisodeRecord {
            id,
            season_number,
            episode_number,
            title,
            missing: false,
        },
    ))
}

pub async fn get_episode(pool: &SqlitePool, id: &str) -> Result<Option<EpisodeRecord>, DbError> {
    let row: Option<(String, String, i32, Option<String>)> = sqlx::query_as(
        "SELECT e.id, e.season_id, e.episode_number, e.title
         FROM episodes e
         INNER JOIN seasons s ON s.id = e.season_id
         INNER JOIN shows sh ON sh.id = s.show_id
         INNER JOIN libraries l ON l.id = sh.library_id AND l.hidden = 0
         WHERE e.id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    Ok(
        row.map(|(id, season_id, episode_number, title)| EpisodeRecord {
            id,
            season_id,
            episode_number,
            title,
        }),
    )
}
