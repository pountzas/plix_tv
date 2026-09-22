use media_core::LibraryKind;
use media_db::{
    get_episode, get_movie, get_progress, get_season, get_show, insert_library, list_libraries,
    put_progress, upsert_movie, upsert_show_tree, EpisodeRecord, LibraryRecord, MovieRecord,
    SeasonRecord, ShowRecord,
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
async fn insert_then_list_libraries() {
    let pool = temp_pool().await;
    let rec = LibraryRecord {
        id: "lib-1".to_string(),
        name: "Films".to_string(),
        kind: LibraryKind::Movies,
        path: r"C:\Media\Movies".to_string(),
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
        path: r"C:\Media\Movies".to_string(),
    };
    insert_library(&pool, &library).await.expect("insert library");

    let movie = MovieRecord {
        id: "movie-heat".to_string(),
        library_id: library.id.clone(),
        title: "Heat".to_string(),
        year: Some(1995),
    };
    upsert_movie(&pool, &movie).await.expect("upsert movie");

    let got = get_movie(&pool, "movie-heat").await.expect("get movie");
    assert_eq!(got, Some(movie));
}

#[tokio::test]
async fn upsert_show_tree_lands_show_season_episode() {
    let pool = temp_pool().await;
    let library = LibraryRecord {
        id: "lib-tv".to_string(),
        name: "TV".to_string(),
        kind: LibraryKind::Tv,
        path: r"C:\Media\Shows".to_string(),
    };
    insert_library(&pool, &library).await.expect("insert library");

    let show = ShowRecord {
        id: "show-bear".to_string(),
        library_id: library.id.clone(),
        title: "The Bear".to_string(),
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

    assert_eq!(get_show(&pool, "show-bear").await.expect("get show"), Some(show));
    assert_eq!(
        get_season(&pool, "season-bear-2").await.expect("get season"),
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
        path: r"C:\Media\Shows".to_string(),
    };
    insert_library(&pool, &library).await.expect("insert library");

    let show = ShowRecord {
        id: "show-rollback".to_string(),
        library_id: library.id.clone(),
        title: "Rollback Test".to_string(),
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
    assert!(!err.to_string().is_empty());

    assert_eq!(
        get_show(&pool, &show.id).await.expect("get show"),
        None,
        "failed upsert must not leave a show row"
    );
}

#[tokio::test]
async fn put_then_get_progress_12345_ms() {
    let pool = temp_pool().await;
    put_progress(&pool, "movie-heat", 12345)
        .await
        .expect("put progress");
    let got = get_progress(&pool, "movie-heat").await.expect("get progress");
    assert_eq!(got, Some(12345));
}
