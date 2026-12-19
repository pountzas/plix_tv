use std::path::Path;

use media_core::{parse_music_file_name, ParsedTrack};
use sqlx::SqlitePool;

use crate::error::DbError;
use crate::libraries::LibraryRecord;

const UNKNOWN_ALBUM: &str = "Unknown";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ArtistRecord {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AlbumRecord {
    pub id: String,
    pub artist_id: String,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TrackRecord {
    pub id: String,
    pub library_id: String,
    pub artist_id: String,
    pub album_id: String,
    pub title: String,
    pub track_number: Option<i32>,
    pub path: String,
}

type TrackRow = (String, String, String, String, String, Option<i32>, String);

fn album_name(parsed: &ParsedTrack) -> &str {
    if parsed.album.is_empty() {
        UNKNOWN_ALBUM
    } else {
        parsed.album.as_str()
    }
}

/// Immediate parent directory, when the file is nested under the library root.
/// `Artist/Album/track` yields `Album`. A file in the library root has no folder album.
fn parent_folder_album(library_root: &Path, file: &Path) -> Option<String> {
    let relative = file.strip_prefix(library_root).ok()?;
    let parent = relative.parent()?;
    if parent.as_os_str().is_empty() {
        return None;
    }
    let name = parent.file_name()?.to_str()?.trim();
    if name.is_empty() {
        None
    } else {
        Some(name.to_string())
    }
}

pub async fn upsert_parsed_track(
    pool: &SqlitePool,
    library_id: &str,
    path: &str,
    parsed: &ParsedTrack,
) -> Result<(), DbError> {
    let artist_id = format!("artist:{}", parsed.artist);
    let stored_album = album_name(parsed);
    let album_id = format!("album:{artist_id}:{stored_album}");
    let track_number = parsed.track_number.map(i32::from);
    let track_id = format!("track:{library_id}:{path}");

    let mut tx = pool.begin().await?;
    sqlx::query(
        "INSERT INTO artists (id, name) VALUES ($1, $2)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name",
    )
    .bind(&artist_id)
    .bind(&parsed.artist)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO albums (id, artist_id, name) VALUES ($1, $2, $3)
         ON CONFLICT(id) DO UPDATE SET
           artist_id = excluded.artist_id,
           name = excluded.name",
    )
    .bind(&album_id)
    .bind(&artist_id)
    .bind(stored_album)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO tracks (id, library_id, artist_id, album_id, title, track_number, path)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT(id) DO UPDATE SET
           library_id = excluded.library_id,
           artist_id = excluded.artist_id,
           album_id = excluded.album_id,
           title = excluded.title,
           track_number = excluded.track_number,
           path = excluded.path",
    )
    .bind(&track_id)
    .bind(library_id)
    .bind(&artist_id)
    .bind(&album_id)
    .bind(&parsed.title)
    .bind(track_number)
    .bind(path)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(())
}

pub async fn list_artists(pool: &SqlitePool) -> Result<Vec<ArtistRecord>, DbError> {
    let rows: Vec<(String, String)> = sqlx::query_as(
        "SELECT DISTINCT a.id, a.name
         FROM artists a
         INNER JOIN tracks t ON t.artist_id = a.id
         INNER JOIN libraries l ON l.id = t.library_id AND l.hidden = 0
         ORDER BY a.name",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(id, name)| ArtistRecord { id, name })
        .collect())
}

pub async fn list_albums(pool: &SqlitePool) -> Result<Vec<AlbumRecord>, DbError> {
    let rows: Vec<(String, String, String)> = sqlx::query_as(
        "SELECT DISTINCT al.id, al.artist_id, al.name
         FROM albums al
         INNER JOIN tracks t ON t.album_id = al.id
         INNER JOIN libraries l ON l.id = t.library_id AND l.hidden = 0
         ORDER BY al.name",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(id, artist_id, name)| AlbumRecord {
            id,
            artist_id,
            name,
        })
        .collect())
}

pub async fn list_tracks(pool: &SqlitePool) -> Result<Vec<TrackRecord>, DbError> {
    let rows: Vec<TrackRow> = sqlx::query_as(
        "SELECT t.id, t.library_id, t.artist_id, t.album_id, t.title, t.track_number, t.path
         FROM tracks t
         INNER JOIN libraries l ON l.id = t.library_id AND l.hidden = 0
         ORDER BY t.title",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(
            |(id, library_id, artist_id, album_id, title, track_number, path)| TrackRecord {
                id,
                library_id,
                artist_id,
                album_id,
                title,
                track_number,
                path,
            },
        )
        .collect())
}

pub async fn get_artist_by_name(
    pool: &SqlitePool,
    name: &str,
) -> Result<Option<ArtistRecord>, DbError> {
    let row: Option<(String, String)> =
        sqlx::query_as("SELECT id, name FROM artists WHERE name = $1")
            .bind(name)
            .fetch_optional(pool)
            .await?;
    Ok(row.map(|(id, name)| ArtistRecord { id, name }))
}

pub async fn get_album(pool: &SqlitePool, id: &str) -> Result<Option<AlbumRecord>, DbError> {
    let row: Option<(String, String, String)> =
        sqlx::query_as("SELECT id, artist_id, name FROM albums WHERE id = $1")
            .bind(id)
            .fetch_optional(pool)
            .await?;
    Ok(row.map(|(id, artist_id, name)| AlbumRecord {
        id,
        artist_id,
        name,
    }))
}

pub async fn get_track_by_title(
    pool: &SqlitePool,
    title: &str,
) -> Result<Option<TrackRecord>, DbError> {
    let row: Option<TrackRow> = sqlx::query_as(
        "SELECT id, library_id, artist_id, album_id, title, track_number, path
         FROM tracks WHERE title = $1",
    )
    .bind(title)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(
        |(id, library_id, artist_id, album_id, title, track_number, path)| TrackRecord {
            id,
            library_id,
            artist_id,
            album_id,
            title,
            track_number,
            path,
        },
    ))
}

pub async fn scan_music_library(
    pool: &SqlitePool,
    library: &LibraryRecord,
) -> Result<u32, DbError> {
    let mut upserted = 0u32;
    scan_music_dir(pool, library, Path::new(&library.path), &mut upserted).await?;
    Ok(upserted)
}

async fn scan_music_dir(
    pool: &SqlitePool,
    library: &LibraryRecord,
    dir: &Path,
    upserted: &mut u32,
) -> Result<(), DbError> {
    let entries = std::fs::read_dir(dir).map_err(|err| DbError::Sqlx(sqlx::Error::Io(err)))?;
    for entry in entries {
        let entry = entry.map_err(|err| DbError::Sqlx(sqlx::Error::Io(err)))?;
        let path = entry.path();
        let file_type = entry
            .file_type()
            .map_err(|err| DbError::Sqlx(sqlx::Error::Io(err)))?;
        if file_type.is_dir() {
            Box::pin(scan_music_dir(pool, library, &path, upserted)).await?;
            continue;
        }
        if !file_type.is_file() {
            continue;
        }
        let is_audio = path
            .extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| matches!(ext.to_ascii_lowercase().as_str(), "mp3" | "flac" | "m4a"));
        if !is_audio {
            continue;
        }
        let Some(file_name) = path.file_name().and_then(|name| name.to_str()) else {
            continue;
        };
        let Some(mut parsed) = parse_music_file_name(file_name) else {
            continue;
        };
        if parsed.album.is_empty() {
            if let Some(album) = parent_folder_album(Path::new(&library.path), &path) {
                if album.to_lowercase() != parsed.artist.to_lowercase() {
                    parsed.album = album;
                }
            }
        }
        upsert_parsed_track(pool, &library.id, &path.display().to_string(), &parsed).await?;
        *upserted += 1;
    }
    Ok(())
}
