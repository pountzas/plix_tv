#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use media_core::stable_media_file_id;
use media_core::{parse_music_file_name, DeviceKind, LibraryKind};
use media_core::{AudioStream, ProbeResult, SubtitleStream, VideoStream};
use media_db::{
    delete_device, effective_duration_ms, find_device_by_token_hash, get_album, get_artist_by_name,
    get_episode, get_media_info, get_movie, get_progress, get_season, get_show, get_track_by_title,
    insert_device, insert_library, list_albums, list_artists, list_continue_watching, list_devices,
    list_libraries, list_tracks, put_progress, replace_streams_for_file, scan_music_library,
    set_movie_tmdb_id_if_null, set_show_tmdb_id_if_null, upsert_media_file, upsert_movie,
    upsert_parsed_track, upsert_show_tree, DeviceRecord, EpisodeRecord, LibraryRecord,
    MediaFileRecord, MovieRecord, SeasonRecord, ShowRecord,
};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};

async fn temp_pool() -> SqlitePool {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
    // Keep tempdir alive for the pool lifetime by leaking the guard in tests.
    std::mem::forget(dir);

    let options = SqliteConnectOptions::new()
        .filename(&db_path)
        .create_if_missing(true);
    let pool = SqlitePool::connect_with(options)
        .await
        .expect("connect sqlite");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("migrate");
    pool
}

#[tokio::test]
async fn replace_streams_for_file_persists_duration_and_track_rows() {
    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-movies".to_string(),
        name: "Movies".to_string(),
        kind: LibraryKind::Movies,
        path: "/media/movies".to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");
    let movie_id = "movie-heat".to_string();
    upsert_movie(
        &pool,
        &MovieRecord {
            id: movie_id.clone(),
            library_id: library.id.clone(),
            title: "Heat".to_string(),
            year: Some(1995),
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("upsert movie");
    upsert_media_file(
        &pool,
        &MediaFileRecord {
            id: movie_id.clone(),
            library_id: library.id.clone(),
            path: "/media/movies/Heat (1995).mkv".to_string(),
            movie_id: Some(movie_id.clone()),
            episode_id: None,
            edition: None,
        },
    )
    .await
    .expect("upsert media file");

    let probe = ProbeResult {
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
    };
    replace_streams_for_file(&pool, &movie_id, &probe)
        .await
        .expect("replace streams");

    let info = get_media_info(&pool, &movie_id)
        .await
        .expect("get media info")
        .expect("media info row");
    assert_eq!(info.duration_ms, Some(10_200_000));
    assert_eq!(info.video.len(), 1);
    assert_eq!(info.video[0].codec.as_deref(), Some("h264"));
    assert_eq!(info.video[0].width, Some(1920));
    assert_eq!(info.audio.len(), 1);
    assert_eq!(info.audio[0].channels, Some(6));
    assert_eq!(info.audio[0].language.as_deref(), Some("eng"));
    assert_eq!(info.subtitles.len(), 1);
    assert_eq!(info.subtitles[0].language.as_deref(), Some("ell"));
}

#[tokio::test]
async fn replace_streams_for_file_replaces_rows_on_rescan() {
    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-movies".to_string(),
        name: "Movies".to_string(),
        kind: LibraryKind::Movies,
        path: "/media/movies".to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");
    let movie_id = "movie-heat".to_string();
    upsert_movie(
        &pool,
        &MovieRecord {
            id: movie_id.clone(),
            library_id: library.id.clone(),
            title: "Heat".to_string(),
            year: Some(1995),
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("upsert movie");
    upsert_media_file(
        &pool,
        &MediaFileRecord {
            id: movie_id.clone(),
            library_id: library.id.clone(),
            path: "/media/movies/Heat (1995).mkv".to_string(),
            movie_id: Some(movie_id.clone()),
            episode_id: None,
            edition: None,
        },
    )
    .await
    .expect("upsert media file");

    replace_streams_for_file(
        &pool,
        &movie_id,
        &ProbeResult {
            container: String::new(),
            duration_ms: Some(1000),
            video: vec![VideoStream {
                index: 0,
                codec: "mpeg2".to_string(),
                width: None,
                height: None,
            }],
            audio: vec![],
            subtitles: vec![],
        },
    )
    .await
    .expect("first replace");
    replace_streams_for_file(
        &pool,
        &movie_id,
        &ProbeResult {
            container: String::new(),
            duration_ms: Some(2000),
            video: vec![VideoStream {
                index: 0,
                codec: "h264".to_string(),
                width: Some(1280),
                height: Some(720),
            }],
            audio: vec![AudioStream {
                index: 1,
                codec: "aac".to_string(),
                language: None,
                channels: Some(2),
            }],
            subtitles: vec![],
        },
    )
    .await
    .expect("second replace");

    let info = get_media_info(&pool, &movie_id)
        .await
        .expect("get media info")
        .expect("media info");
    assert_eq!(info.duration_ms, Some(2000));
    assert_eq!(info.video.len(), 1);
    assert_eq!(info.video[0].codec.as_deref(), Some("h264"));
    let video_count: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM video_streams WHERE media_file_id = ?")
            .bind(&movie_id)
            .fetch_one(&pool)
            .await
            .expect("count video");
    assert_eq!(video_count, 1);
}

#[tokio::test]
async fn insert_then_list_libraries() {
    let pool = temp_pool().await;
    let rec = LibraryRecord {
        id: "lib-1".to_string(),
        name: "Films".to_string(),
        kind: LibraryKind::Movies,
        path: "/media/movies".to_string(),
        hidden: false,
    };

    insert_library(&pool, &rec).await.expect("insert");
    let listed = list_libraries(&pool).await.expect("list");

    assert_eq!(listed, vec![rec]);
}

#[tokio::test]
async fn upsert_then_get_movie_heat() {
    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-movies".to_string(),
        name: "Movies".to_string(),
        kind: LibraryKind::Movies,
        path: "/media/movies".to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let movie = MovieRecord {
        id: "movie-heat".to_string(),
        library_id: library.id.clone(),
        title: "Heat".to_string(),
        year: Some(1995),
        tmdb_id: None,
        pegi_age: None,
    };
    upsert_movie(&pool, &movie).await.expect("upsert movie");

    let got = get_movie(&pool, "movie-heat").await.expect("get movie");
    assert_eq!(got, Some(movie));
}

#[tokio::test]
async fn movie_and_show_tmdb_id_round_trip_and_stays_null_until_set() {
    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-movies".to_string(),
        name: "Movies".to_string(),
        kind: LibraryKind::Movies,
        path: "/media/movies".to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let movie = MovieRecord {
        id: "movie-tmdb".to_string(),
        library_id: library.id.clone(),
        title: "Heat".to_string(),
        year: Some(1995),
        tmdb_id: Some(949),
        pegi_age: None,
    };
    upsert_movie(&pool, &movie).await.expect("upsert movie");
    assert_eq!(
        get_movie(&pool, "movie-tmdb").await.expect("get"),
        Some(movie.clone())
    );
    assert!(!set_movie_tmdb_id_if_null(&pool, "movie-tmdb", 1)
        .await
        .expect("set"));
    assert_eq!(
        get_movie(&pool, "movie-tmdb").await.expect("get"),
        Some(movie)
    );

    upsert_movie(
        &pool,
        &MovieRecord {
            id: "movie-tmdb".to_string(),
            library_id: library.id.clone(),
            title: "Heat (director's cut)".to_string(),
            year: Some(1995),
            tmdb_id: Some(999),
            pegi_age: None,
        },
    )
    .await
    .expect("rescan upsert");
    let after_rescan = get_movie(&pool, "movie-tmdb")
        .await
        .expect("get")
        .expect("row");
    assert_eq!(after_rescan.title, "Heat (director's cut)");
    assert_eq!(after_rescan.tmdb_id, Some(949));

    let tv_library = LibraryRecord {
        id: "lib-tv".to_string(),
        name: "TV".to_string(),
        kind: LibraryKind::Tv,
        path: "/media/shows".to_string(),
        hidden: false,
    };
    insert_library(&pool, &tv_library)
        .await
        .expect("insert tv library");
    let show = ShowRecord {
        id: "show-tmdb".to_string(),
        library_id: tv_library.id.clone(),
        title: "The Bear".to_string(),
        tmdb_id: Some(136_315),
        pegi_age: None,
    };
    let season = SeasonRecord {
        id: "season-tmdb-1".to_string(),
        show_id: show.id.clone(),
        season_number: 1,
    };
    let episode = EpisodeRecord {
        id: "ep-tmdb-s01e01".to_string(),
        season_id: season.id.clone(),
        episode_number: 1,
        title: None,
    };
    upsert_show_tree(&pool, &show, &season, &episode)
        .await
        .expect("upsert show tree");
    assert_eq!(get_show(&pool, "show-tmdb").await.expect("get"), Some(show));
    assert!(!set_show_tmdb_id_if_null(&pool, "show-tmdb", 1)
        .await
        .expect("set show"));
}

#[tokio::test]
async fn upsert_show_tree_lands_show_season_episode() {
    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-tv".to_string(),
        name: "TV".to_string(),
        kind: LibraryKind::Tv,
        path: "/media/shows".to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let show = ShowRecord {
        id: "show-bear".to_string(),
        library_id: library.id.clone(),
        title: "The Bear".to_string(),
        tmdb_id: None,
        pegi_age: None,
    };
    let season = SeasonRecord {
        id: "season-bear-2".to_string(),
        show_id: show.id.clone(),
        season_number: 2,
    };
    let episode = EpisodeRecord {
        id: "ep-bear-s02e04".to_string(),
        season_id: season.id.clone(),
        episode_number: 4,
        title: Some("Honeydew".to_string()),
    };

    upsert_show_tree(&pool, &show, &season, &episode)
        .await
        .expect("upsert show tree");

    assert_eq!(
        get_show(&pool, "show-bear").await.expect("get show"),
        Some(show)
    );
    assert_eq!(
        get_season(&pool, "season-bear-2")
            .await
            .expect("get season"),
        Some(season)
    );
    assert_eq!(
        get_episode(&pool, "ep-bear-s02e04")
            .await
            .expect("get episode"),
        Some(episode)
    );
}

#[tokio::test]
async fn upsert_show_tree_rolls_back_when_episode_insert_fails() {
    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-tv-rollback".to_string(),
        name: "TV".to_string(),
        kind: LibraryKind::Tv,
        path: "/media/shows".to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let show = ShowRecord {
        id: "show-rollback".to_string(),
        library_id: library.id.clone(),
        title: "Rollback Test".to_string(),
        tmdb_id: None,
        pegi_age: None,
    };
    let season = SeasonRecord {
        id: "season-rollback-1".to_string(),
        show_id: show.id.clone(),
        season_number: 1,
    };
    let episode = EpisodeRecord {
        id: "ep-rollback-bad-fk".to_string(),
        season_id: "missing-season-id".to_string(),
        episode_number: 1,
        title: None,
    };

    let err = upsert_show_tree(&pool, &show, &season, &episode)
        .await
        .expect_err("episode FK must fail");
    assert_ne!(err.to_string().len(), 0);

    assert_eq!(
        get_show(&pool, &show.id).await.expect("get show"),
        None,
        "failed upsert must not leave a show row"
    );
}

#[tokio::test]
async fn continue_watching_lists_older_in_progress_behind_many_watched() {
    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-movies".to_string(),
        name: "Movies".to_string(),
        kind: LibraryKind::Movies,
        path: "/media/movies".to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let in_progress_id = "movie-resume".to_string();
    upsert_movie(
        &pool,
        &MovieRecord {
            id: in_progress_id.clone(),
            library_id: library.id.clone(),
            title: "Resume Me".to_string(),
            year: None,
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("movie");
    upsert_media_file(
        &pool,
        &MediaFileRecord {
            id: in_progress_id.clone(),
            library_id: library.id.clone(),
            path: "/media/resume.mkv".to_string(),
            movie_id: Some(in_progress_id.clone()),
            episode_id: None,
            edition: None,
        },
    )
    .await
    .expect("file");
    put_progress(&pool, &in_progress_id, 1_000, Some(10_000))
        .await
        .expect("put in-progress");

    for index in 0..30_u32 {
        let movie_id = format!("movie-watched-{index}");
        upsert_movie(
            &pool,
            &MovieRecord {
                id: movie_id.clone(),
                library_id: library.id.clone(),
                title: format!("Watched {index}"),
                year: None,
                tmdb_id: None,
                pegi_age: None,
            },
        )
        .await
        .expect("movie");
        upsert_media_file(
            &pool,
            &MediaFileRecord {
                id: movie_id.clone(),
                library_id: library.id.clone(),
                path: format!("/media/{index}.mkv"),
                movie_id: Some(movie_id.clone()),
                episode_id: None,
                edition: None,
            },
        )
        .await
        .expect("file");
        put_progress(&pool, &movie_id, 9_500, Some(10_000))
            .await
            .expect("put watched");
        tokio::time::sleep(std::time::Duration::from_millis(2)).await;
    }

    let items = list_continue_watching(&pool, 3, None)
        .await
        .expect("list continue watching");
    assert_eq!(items.len(), 1);
    assert_eq!(items[0].media_id, in_progress_id);
}

#[tokio::test]
async fn effective_duration_resolves_stable_file_id() {
    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-dur".to_string(),
        name: "Movies".to_string(),
        kind: LibraryKind::Movies,
        path: "/media/movies".to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");
    let movie_id = "movie-duration".to_string();
    upsert_movie(
        &pool,
        &MovieRecord {
            id: movie_id.clone(),
            library_id: library.id.clone(),
            title: "Duration".to_string(),
            year: None,
            tmdb_id: None,
            pegi_age: None,
        },
    )
    .await
    .expect("movie");
    let path = "/media/movies/Duration.mkv".to_string();
    let file_id = stable_media_file_id(&library.id, &path);
    upsert_media_file(
        &pool,
        &MediaFileRecord {
            id: file_id.clone(),
            library_id: library.id.clone(),
            path,
            movie_id: Some(movie_id.clone()),
            episode_id: None,
            edition: None,
        },
    )
    .await
    .expect("file");
    sqlx::query("UPDATE media_files SET duration_ms = ? WHERE id = ?")
        .bind(7_200_000_i64)
        .bind(&file_id)
        .execute(&pool)
        .await
        .expect("duration");

    let from_file = effective_duration_ms(&pool, &file_id, None)
        .await
        .expect("duration for file id");
    assert_eq!(from_file, Some(7_200_000));

    let from_title = effective_duration_ms(&pool, &movie_id, None)
        .await
        .expect("duration for title id");
    assert_eq!(from_title, Some(7_200_000));

    put_progress(&pool, &file_id, 1_000, None)
        .await
        .expect("progress");
    let items = list_continue_watching(&pool, 10, None)
        .await
        .expect("continue watching");
    assert!(
        items
            .iter()
            .any(|row| row.media_id == file_id && row.duration_ms == Some(7_200_000)),
        "continue watching should pick up file duration for stable file id"
    );
}

#[tokio::test]
async fn put_then_get_progress_12345_ms() {
    let pool = temp_pool().await;
    put_progress(&pool, "movie-heat", 12345, None)
        .await
        .expect("put progress");
    let got = get_progress(&pool, "movie-heat")
        .await
        .expect("get progress");
    assert_eq!(got, Some(12345));
}

#[tokio::test]
async fn insert_and_find_device_by_token_hash() {
    let pool = temp_pool().await;
    let rec = DeviceRecord {
        id: "dev-pixel".to_string(),
        name: "Pixel".to_string(),
        kind: DeviceKind::Phone,
        token_hash: "abc".to_string(),
        capabilities_json: None,
        last_seen_at: None,
        is_admin: false,
        max_pegi: None,
    };

    insert_device(&pool, &rec).await.expect("insert device");
    let found = find_device_by_token_hash(&pool, "abc")
        .await
        .expect("find by token hash");

    assert_eq!(found.map(|d| d.name), Some("Pixel".to_string()));
}

#[tokio::test]
async fn list_and_delete_devices() {
    let pool = temp_pool().await;
    let phone = DeviceRecord {
        id: "dev-phone".to_string(),
        name: "Pixel".to_string(),
        kind: DeviceKind::Phone,
        token_hash: "hash-phone".to_string(),
        capabilities_json: None,
        last_seen_at: None,
        is_admin: false,
        max_pegi: None,
    };
    let tv = DeviceRecord {
        id: "dev-tv".to_string(),
        name: "Living Room".to_string(),
        kind: DeviceKind::Tv,
        token_hash: "hash-tv".to_string(),
        capabilities_json: None,
        last_seen_at: None,
        is_admin: false,
        max_pegi: None,
    };

    insert_device(&pool, &phone).await.expect("insert phone");
    insert_device(&pool, &tv).await.expect("insert tv");

    let listed = list_devices(&pool).await.expect("list devices");
    assert_eq!(listed, vec![tv.clone(), phone.clone()]);

    delete_device(&pool, "dev-phone")
        .await
        .expect("delete phone");
    let after = list_devices(&pool).await.expect("list after delete");
    assert_eq!(after, vec![tv]);
}

#[tokio::test]
async fn music_scan_upserts_radiohead_airbag() {
    let pool = temp_pool().await;
    let dir = tempfile::tempdir().expect("tempdir");
    let file_name = "01 - Radiohead - Airbag.mp3";
    std::fs::write(dir.path().join(file_name), b"not-audio").expect("write mp3");

    let library = LibraryRecord {
        id: "lib-music".to_string(),
        name: "Music".to_string(),
        kind: LibraryKind::Music,
        path: dir.path().display().to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let upserted = scan_music_library(&pool, &library)
        .await
        .expect("scan music");
    assert_eq!(upserted, 1);

    let artist = get_artist_by_name(&pool, "Radiohead")
        .await
        .expect("get artist")
        .expect("artist row");
    assert_eq!(artist.name, "Radiohead");

    let track = get_track_by_title(&pool, "Airbag")
        .await
        .expect("get track")
        .expect("track row");
    assert_eq!(track.title, "Airbag");
    assert_eq!(track.track_number, Some(1));
    assert!(track.path.ends_with(file_name));

    let album = get_album(&pool, &track.album_id)
        .await
        .expect("get album")
        .expect("album row");
    assert_eq!(album.name, "Unknown");
    assert_eq!(album.artist_id, artist.id);
}

#[tokio::test]
async fn music_scan_reads_nested_folders_and_skips_other_files() {
    let pool = temp_pool().await;
    let dir = tempfile::tempdir().expect("tempdir");
    let nested = dir.path().join("Radiohead").join("OK Computer");
    std::fs::create_dir_all(&nested).expect("nested dirs");
    std::fs::write(nested.join("01 - Radiohead - Airbag.mp3"), b"a").expect("mp3");
    std::fs::write(nested.join("02 - Radiohead - Airbag.mp3"), b"b").expect("second");
    std::fs::write(dir.path().join("notes.txt"), b"skip").expect("text");
    std::fs::write(nested.join("cover.jpg"), b"skip").expect("cover");
    std::fs::write(dir.path().join("random.mp3"), b"skip").expect("unparsed");

    let library = LibraryRecord {
        id: "lib-music".to_string(),
        name: "Music".to_string(),
        kind: LibraryKind::Music,
        path: dir.path().display().to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let upserted = scan_music_library(&pool, &library).await.expect("scan");
    assert_eq!(upserted, 2);

    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM tracks")
        .fetch_one(&pool)
        .await
        .expect("count");
    assert_eq!(count, 2);
}

#[tokio::test]
async fn music_scan_ignores_artist_folder_as_album() {
    let pool = temp_pool().await;
    let dir = tempfile::tempdir().expect("tempdir");
    let artist_dir = dir.path().join("Radiohead");
    std::fs::create_dir_all(&artist_dir).expect("artist dir");
    std::fs::write(artist_dir.join("Radiohead - Airbag.mp3"), b"a").expect("track");
    let library = LibraryRecord {
        id: "lib-music".to_string(),
        name: "Music".to_string(),
        kind: LibraryKind::Music,
        path: dir.path().display().to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");
    assert_eq!(scan_music_library(&pool, &library).await.expect("scan"), 1);
    let track = get_track_by_title(&pool, "Airbag")
        .await
        .expect("track")
        .expect("row");
    let album = get_album(&pool, &track.album_id)
        .await
        .expect("album")
        .expect("album row");
    assert_eq!(album.name, "Unknown");
}

#[tokio::test]
async fn music_scan_fills_album_and_keeps_unnumbered_tracks() {
    let pool = temp_pool().await;
    let dir = tempfile::tempdir().expect("tempdir");
    let album_dir = dir.path().join("Radiohead").join("OK Computer");
    std::fs::create_dir_all(&album_dir).expect("album dir");
    std::fs::write(album_dir.join("01 - Radiohead - Airbag.mp3"), b"a").expect("numbered");
    std::fs::write(
        album_dir.join("Radiohead - Subterranean Homesick Alien.mp3"),
        b"b",
    )
    .expect("unnumbered");
    std::fs::write(dir.path().join("random.mp3"), b"skip").expect("unparsed");
    std::fs::write(
        dir.path()
            .join("Radiohead - In Rainbows - Weird Fishes.mp3"),
        b"c",
    )
    .expect("filename album");
    let other_album = dir.path().join("Kid A");
    std::fs::create_dir_all(&other_album).expect("other album");
    std::fs::write(
        other_album.join("Radiohead - OK Computer - Paranoid Android.mp3"),
        b"d",
    )
    .expect("filename album wins");

    let library = LibraryRecord {
        id: "lib-music".to_string(),
        name: "Music".to_string(),
        kind: LibraryKind::Music,
        path: dir.path().display().to_string(),
        hidden: false,
    };
    insert_library(&pool, &library)
        .await
        .expect("insert library");

    let upserted = scan_music_library(&pool, &library).await.expect("scan");
    assert_eq!(upserted, 4);

    let airbag = get_track_by_title(&pool, "Airbag")
        .await
        .expect("airbag")
        .expect("airbag row");
    assert_eq!(airbag.track_number, Some(1));
    let airbag_album = get_album(&pool, &airbag.album_id)
        .await
        .expect("airbag album")
        .expect("airbag album row");
    assert_eq!(airbag_album.name, "OK Computer");

    let alien = get_track_by_title(&pool, "Subterranean Homesick Alien")
        .await
        .expect("alien")
        .expect("alien row");
    assert_eq!(alien.track_number, None);
    let alien_album = get_album(&pool, &alien.album_id)
        .await
        .expect("alien album")
        .expect("alien album row");
    assert_eq!(alien_album.name, "OK Computer");
    assert_eq!(alien_album.id, airbag_album.id);

    let fishes = get_track_by_title(&pool, "Weird Fishes")
        .await
        .expect("fishes")
        .expect("fishes row");
    assert_eq!(fishes.track_number, None);
    let fishes_album = get_album(&pool, &fishes.album_id)
        .await
        .expect("fishes album")
        .expect("fishes album row");
    assert_eq!(fishes_album.name, "In Rainbows");

    let paranoid = get_track_by_title(&pool, "Paranoid Android")
        .await
        .expect("paranoid")
        .expect("paranoid row");
    assert_eq!(paranoid.track_number, None);
    let paranoid_album = get_album(&pool, &paranoid.album_id)
        .await
        .expect("paranoid album")
        .expect("paranoid album row");
    assert_eq!(paranoid_album.name, "OK Computer");
    assert_eq!(paranoid_album.id, airbag_album.id);
}

#[tokio::test]
async fn list_music_returns_radiohead_airbag() {
    let pool = temp_pool().await;
    let file_name = "01 - Radiohead - Airbag.mp3";
    let path = format!("/music/{file_name}");
    insert_library(
        &pool,
        &LibraryRecord {
            id: "lib-music".to_string(),
            name: "Music".to_string(),
            kind: LibraryKind::Music,
            path: "/music".to_string(),
            hidden: false,
        },
    )
    .await
    .expect("insert library");
    let parsed = parse_music_file_name(file_name).expect("parse");
    upsert_parsed_track(&pool, "lib-music", &path, &parsed)
        .await
        .expect("upsert");

    let artists = list_artists(&pool).await.expect("artists");
    assert_eq!(artists.len(), 1);
    assert_eq!(artists[0].name, "Radiohead");

    let albums = list_albums(&pool).await.expect("albums");
    assert_eq!(albums.len(), 1);
    assert_eq!(albums[0].name, "Unknown");
    assert_eq!(albums[0].artist_id, artists[0].id);

    let tracks = list_tracks(&pool).await.expect("tracks");
    assert_eq!(tracks.len(), 1);
    assert_eq!(tracks[0].title, "Airbag");
    assert_eq!(tracks[0].track_number, Some(1));
    assert_eq!(tracks[0].path, path);
    assert_eq!(tracks[0].library_id, "lib-music");
    assert_eq!(tracks[0].artist_id, artists[0].id);
    assert_eq!(tracks[0].album_id, albums[0].id);
}
