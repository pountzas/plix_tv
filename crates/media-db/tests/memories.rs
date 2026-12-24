#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
use media_core::{stable_memory_item_id, LibraryKind, MemoryMediaKind};
use media_db::{
    get_memory_item, insert_library, list_memory_items,
    memories::delete_memory_items_not_seen_since, upsert_memory_item, LibraryRecord,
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
            hidden: false,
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
            hidden: false,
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

#[tokio::test]
#[allow(clippy::too_many_lines)] // One fixture covers prune rules for multiple libraries in a single scenario.
async fn delete_memory_items_not_seen_since_drops_stale_and_null_for_library_only() {
    let pool = test_pool().await;
    for (lib_id, lib_name) in [("lib-a", "A"), ("lib-b", "B")] {
        insert_library(
            &pool,
            &LibraryRecord {
                id: lib_id.to_string(),
                name: lib_name.to_string(),
                kind: LibraryKind::Memories,
                path: format!("/photos/{lib_id}"),
                hidden: false,
            },
        )
        .await
        .expect("insert library");
    }

    let stale_path = "/photos/lib-a/stale.jpg".to_string();
    let fresh_path = "/photos/lib-a/fresh.jpg".to_string();
    let lib_b_path = "/photos/lib-b/keep.jpg".to_string();

    upsert_memory_item(
        &pool,
        &MemoryItemRecord {
            id: stable_memory_item_id("lib-a", &stale_path),
            library_id: "lib-a".to_string(),
            path: stale_path.clone(),
            media_kind: MemoryMediaKind::Photo,
            taken_at: None,
            width: None,
            height: None,
            duration_ms: None,
        },
        1,
    )
    .await
    .expect("stale");
    upsert_memory_item(
        &pool,
        &MemoryItemRecord {
            id: stable_memory_item_id("lib-a", &fresh_path),
            library_id: "lib-a".to_string(),
            path: fresh_path,
            media_kind: MemoryMediaKind::Photo,
            taken_at: None,
            width: None,
            height: None,
            duration_ms: None,
        },
        2,
    )
    .await
    .expect("fresh");
    upsert_memory_item(
        &pool,
        &MemoryItemRecord {
            id: stable_memory_item_id("lib-b", &lib_b_path),
            library_id: "lib-b".to_string(),
            path: lib_b_path.clone(),
            media_kind: MemoryMediaKind::Photo,
            taken_at: None,
            width: None,
            height: None,
            duration_ms: None,
        },
        1,
    )
    .await
    .expect("lib-b");

    sqlx::query(
        "INSERT INTO memory_items (id, library_id, path, media_kind, taken_at)
         VALUES ($1, $2, $3, $4, NULL)",
    )
    .bind(stable_memory_item_id("lib-a", "/photos/lib-a/legacy.jpg"))
    .bind("lib-a")
    .bind("/photos/lib-a/legacy.jpg")
    .bind("photo")
    .execute(&pool)
    .await
    .expect("legacy null seen_at");

    delete_memory_items_not_seen_since(&pool, "lib-a", 2)
        .await
        .expect("delete stale");

    assert!(
        get_memory_item(
            &pool,
            &stable_memory_item_id("lib-a", "/photos/lib-a/stale.jpg"),
        )
        .await
        .expect("get stale")
        .is_none(),
        "stale lib-a row should be removed"
    );
    assert!(
        get_memory_item(
            &pool,
            &stable_memory_item_id("lib-a", "/photos/lib-a/legacy.jpg")
        )
        .await
        .expect("get legacy")
        .is_none(),
        "NULL seen_at lib-a row should be removed"
    );
    assert!(
        get_memory_item(
            &pool,
            &stable_memory_item_id("lib-a", "/photos/lib-a/fresh.jpg")
        )
        .await
        .expect("get fresh")
        .is_some(),
        "fresh lib-a row should remain"
    );
    assert!(
        get_memory_item(&pool, &stable_memory_item_id("lib-b", &lib_b_path))
            .await
            .expect("get lib-b")
            .is_some(),
        "lib-b row should remain"
    );
}
