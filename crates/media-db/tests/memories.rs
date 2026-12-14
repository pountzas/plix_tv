use media_core::{stable_memory_item_id, LibraryKind, MemoryMediaKind};
use media_db::{
    get_memory_item, insert_library, list_memory_items, upsert_memory_item, LibraryRecord,
    MemoryItemRecord,
};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};

async fn test_pool() -> SqlitePool {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
    std::mem::forget(dir);

    let options = SqliteConnectOptions::new()
        .filename(&db_path)
        .create_if_missing(true);
    let pool = SqlitePool::connect_with(options).await.expect("connect");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("migrate");
    pool
}

#[tokio::test]
async fn libraries_kind_memories_round_trips() {
    let pool = test_pool().await;
    insert_library(
        &pool,
        &LibraryRecord {
            id: "lib-1".to_string(),
            name: "Mem".to_string(),
            kind: LibraryKind::Memories,
            path: "/photos".to_string(),
        },
    )
    .await
    .expect("insert");
    let libs = media_db::list_libraries(&pool).await.expect("list");
    assert_eq!(libs[0].kind, LibraryKind::Memories);
}

#[tokio::test]
async fn memory_items_list_newest_first() {
    let pool = test_pool().await;
    let library_id = "lib-1".to_string();
    insert_library(
        &pool,
        &LibraryRecord {
            id: library_id.clone(),
            name: "Mem".to_string(),
            kind: LibraryKind::Memories,
            path: "/photos".to_string(),
        },
    )
    .await
    .expect("insert");

    let older_path = "/photos/old.jpg".to_string();
    let newer_path = "/photos/new.jpg".to_string();
    upsert_memory_item(
        &pool,
        &MemoryItemRecord {
            id: stable_memory_item_id(&library_id, &older_path),
            library_id: library_id.clone(),
            path: older_path,
            media_kind: MemoryMediaKind::Photo,
            taken_at: Some("2020-01-01T00:00:00Z".to_string()),
            width: Some(100),
            height: Some(200),
            duration_ms: None,
        },
        1,
    )
    .await
    .expect("older");
    upsert_memory_item(
        &pool,
        &MemoryItemRecord {
            id: stable_memory_item_id(&library_id, &newer_path),
            library_id: library_id.clone(),
            path: newer_path.clone(),
            media_kind: MemoryMediaKind::Photo,
            taken_at: Some("2024-06-01T12:00:00Z".to_string()),
            width: Some(300),
            height: Some(400),
            duration_ms: None,
        },
        1,
    )
    .await
    .expect("newer");

    let items = list_memory_items(&pool).await.expect("list");
    assert_eq!(items.len(), 2);
    assert_eq!(items[0].path, newer_path);
    assert_eq!(
        get_memory_item(&pool, &items[0].id)
            .await
            .expect("get")
            .expect("row")
            .width,
        Some(300)
    );
}
