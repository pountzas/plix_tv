use media_core::LibraryKind;
use media_db::{insert_library, list_libraries, LibraryRecord};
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
