use std::io::Cursor;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use exif::experimental::Writer;
use exif::{Field, In, Tag, Value};
use http_body_util::BodyExt;
use image::{ImageEncoder, Rgb, RgbImage};
use media_core::{encode_path_segment, LibraryKind, MemoryMediaKind};
use media_db::{insert_library, upsert_memory_item, LibraryRecord, MemoryItemRecord};
use media_server::{
    app, is_placeholder_thumbnail_jpeg, thumbnail_cache_key, AppState, ThumbnailCache,
};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

mod common;
use common::local;

fn memories_fixture(name: &str) -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../media-core/tests/fixtures/memories")
        .join(name)
}

async fn test_state_with_thumbnails() -> (AppState, tempfile::TempDir) {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("media.db");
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
    let mut state = AppState::new(pool);
    state.thumbnails = ThumbnailCache::open(dir.path().join("thumbnails"));
    (state, dir)
}

async fn seed_memory_item(
    state: &AppState,
    id: &str,
    path: &std::path::Path,
    kind: MemoryMediaKind,
) {
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-mem".to_string(),
            name: "Trips".to_string(),
            kind: LibraryKind::Memories,
            path: "/photos".to_string(),
        },
    )
    .await
    .expect("library");
    let path_str = path.to_str().expect("utf8 path");
    upsert_memory_item(
        &state.pool,
        &MemoryItemRecord {
            id: id.to_string(),
            library_id: "lib-mem".to_string(),
            path: path_str.to_string(),
            media_kind: kind,
            taken_at: None,
            width: None,
            height: None,
            duration_ms: None,
        },
        1,
    )
    .await
    .expect("memory item");
}

fn write_landscape_jpeg_with_orientation(dest: &std::path::Path, orientation: u16) {
    let mut img = RgbImage::new(400, 200);
    for (x, y, pixel) in img.enumerate_pixels_mut() {
        *pixel = Rgb([((x * 255) / 400) as u8, ((y * 255) / 200) as u8, 128]);
    }
    let mut raw = Vec::new();
    let encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut raw, 90);
    encoder
        .write_image(
            img.as_raw(),
            img.width(),
            img.height(),
            image::ExtendedColorType::Rgb8,
        )
        .expect("encode");

    let orient = Field {
        tag: Tag::Orientation,
        ifd_num: In::PRIMARY,
        value: Value::Short(vec![orientation]),
    };
    let mut writer = Writer::new();
    writer.push_field(&orient);
    let mut tiff = Cursor::new(Vec::new());
    writer.write(&mut tiff, true).expect("exif");
    let mut app1_payload = b"Exif\0\0".to_vec();
    app1_payload.extend_from_slice(&tiff.into_inner());
    let seg_len = app1_payload.len() + 2;
    assert!(raw.starts_with(&[0xff, 0xd8]));
    let mut out = vec![0xff, 0xd8];
    out.extend_from_slice(&[0xff, 0xe1]);
    out.extend_from_slice(&(u16::try_from(seg_len).expect("seg").to_be_bytes()));
    out.extend_from_slice(&app1_payload);
    out.extend_from_slice(&raw[2..]);
    std::fs::write(dest, out).expect("write");
}

fn jpeg_longest_edge(bytes: &[u8]) -> u32 {
    let img = image::load_from_memory(bytes).expect("decode jpeg");
    img.width().max(img.height())
}

#[tokio::test]
async fn get_thumbnail_photo_returns_jpeg_within_requested_size() {
    let (state, _dir) = test_state_with_thumbnails().await;
    let photo = _dir.path().join("holiday.jpg");
    std::fs::copy(memories_fixture("holiday.jpg"), &photo).expect("copy");
    seed_memory_item(&state, "mem-holiday", &photo, MemoryMediaKind::Photo).await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/thumbnails/mem-holiday?size=256")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(
        response
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok()),
        Some("image/jpeg")
    );
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert!(jpeg_longest_edge(&body) <= 256);
}

#[tokio::test]
async fn get_thumbnail_applies_exif_orientation_six() {
    let (state, dir) = test_state_with_thumbnails().await;
    let photo = dir.path().join("oriented.jpg");
    write_landscape_jpeg_with_orientation(&photo, 6);
    seed_memory_item(&state, "mem-oriented", &photo, MemoryMediaKind::Photo).await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/thumbnails/mem-oriented?size=256")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    let img = image::load_from_memory(&body).expect("jpeg");
    assert!(img.width() < img.height(), "portrait after orientation");
}

#[tokio::test]
async fn get_thumbnail_uses_disk_cache_until_source_changes() {
    let (state, dir) = test_state_with_thumbnails().await;
    let photo = dir.path().join("cached.jpg");
    std::fs::copy(memories_fixture("holiday.jpg"), &photo).expect("copy");
    seed_memory_item(&state, "mem-cache", &photo, MemoryMediaKind::Photo).await;

    let uri = "/thumbnails/mem-cache?size=256";
    let first = app(state.clone())
        .oneshot(local(
            Request::builder().uri(uri).body(Body::empty()).unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    let first_bytes = first.into_body().collect().await.unwrap().to_bytes();

    let meta = std::fs::metadata(&photo).expect("meta");
    let key = thumbnail_cache_key(
        "mem-cache",
        256,
        meta.len(),
        meta.modified()
            .unwrap()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64,
    );
    let cache_path = state.thumbnails.cache_path(&key).expect("disk cache");
    assert!(cache_path.is_file());

    let second = app(state.clone())
        .oneshot(local(
            Request::builder().uri(uri).body(Body::empty()).unwrap(),
        ))
        .await
        .unwrap();
    let second_bytes = second.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&second_bytes[..], &first_bytes[..]);

    std::thread::sleep(std::time::Duration::from_millis(50));
    std::fs::write(&photo, b"not a valid image anymore but longer content").expect("mutate");
    let meta_after = std::fs::metadata(&photo).expect("meta after");
    let new_key = thumbnail_cache_key(
        "mem-cache",
        256,
        meta_after.len(),
        meta_after
            .modified()
            .unwrap()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64,
    );
    assert_ne!(new_key, key);

    let third = app(state.clone())
        .oneshot(local(
            Request::builder().uri(uri).body(Body::empty()).unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(third.status(), StatusCode::OK);
    let new_cache_path = state
        .thumbnails
        .cache_path(&new_key)
        .expect("new cache file");
    assert!(new_cache_path.is_file());
}

#[tokio::test]
async fn get_thumbnail_rejects_non_numeric_size() {
    let (state, _dir) = test_state_with_thumbnails().await;
    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/thumbnails/any?size=big")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn get_thumbnail_defaults_and_clamps_size() {
    let (state, dir) = test_state_with_thumbnails().await;
    let photo = dir.path().join("holiday.jpg");
    std::fs::copy(memories_fixture("holiday.jpg"), &photo).expect("copy");
    seed_memory_item(&state, "mem-size", &photo, MemoryMediaKind::Photo).await;

    for (query, max_edge) in [("", 256), ("?size=512", 512), ("?size=999", 512)] {
        let response = app(state.clone())
            .oneshot(local(
                Request::builder()
                    .uri(format!("/thumbnails/mem-size{query}"))
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let body = response.into_body().collect().await.unwrap().to_bytes();
        assert!(jpeg_longest_edge(&body) <= max_edge);
    }
}

#[tokio::test]
async fn get_thumbnail_video_returns_jpeg() {
    let (state, dir) = test_state_with_thumbnails().await;
    let video = dir.path().join("clip.mp4");
    std::fs::copy(memories_fixture("clip.mp4"), &video).expect("copy");
    seed_memory_item(&state, "mem-video", &video, MemoryMediaKind::Video).await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/thumbnails/mem-video?size=256")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert!(jpeg_longest_edge(&body) <= 256);
    if which::which("ffmpeg").is_ok() {
        assert!(
            !is_placeholder_thumbnail_jpeg(&body),
            "ffmpeg should extract a real frame when available"
        );
    }
}

#[tokio::test]
async fn get_thumbnail_video_without_ffmpeg_returns_placeholder_and_skips_cache() {
    let (mut state, dir) = test_state_with_thumbnails().await;
    state.thumbnail_ffmpeg_bin = Some(std::path::PathBuf::from(
        r"Z:\__plix_thumbnails_test__\missing-ffmpeg.exe",
    ));
    let video = dir.path().join("clip.mp4");
    std::fs::copy(memories_fixture("clip.mp4"), &video).expect("copy");
    seed_memory_item(&state, "mem-video-off", &video, MemoryMediaKind::Video).await;

    let uri = "/thumbnails/mem-video-off?size=256";
    let first = app(state.clone())
        .oneshot(local(
            Request::builder().uri(uri).body(Body::empty()).unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    let body = first.into_body().collect().await.unwrap().to_bytes();
    assert!(is_placeholder_thumbnail_jpeg(&body));

    let meta = std::fs::metadata(&video).expect("meta");
    let key = thumbnail_cache_key(
        "mem-video-off",
        256,
        meta.len(),
        meta.modified()
            .unwrap()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64,
    );
    assert!(!state.thumbnails.contains(&key));
}

#[tokio::test]
async fn get_thumbnail_undecodable_photo_returns_placeholder_jpeg() {
    let (state, dir) = test_state_with_thumbnails().await;
    let photo = dir.path().join("fake.heic");
    std::fs::write(&photo, b"not-heic").expect("write");
    seed_memory_item(&state, "mem-heic", &photo, MemoryMediaKind::Photo).await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri("/thumbnails/mem-heic?size=256")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert!(jpeg_longest_edge(&body) <= 256);
}

#[tokio::test]
async fn get_thumbnail_unknown_or_non_memory_id_is_not_found() {
    let (state, dir) = test_state_with_thumbnails().await;
    let photo = dir.path().join("holiday.jpg");
    std::fs::copy(memories_fixture("holiday.jpg"), &photo).expect("copy");
    let path_str = photo.to_str().unwrap();
    insert_library(
        &state.pool,
        &LibraryRecord {
            id: "lib-movies".to_string(),
            name: "Films".to_string(),
            kind: LibraryKind::Movies,
            path: "/media".to_string(),
        },
    )
    .await
    .expect("library");
    sqlx::query(
        "INSERT INTO media_files (id, library_id, path, movie_id, episode_id) VALUES (?, ?, ?, NULL, NULL)",
    )
    .bind("movie-file")
    .bind("lib-movies")
    .bind(path_str)
    .execute(&state.pool)
    .await
    .expect("media file");

    for id in ["missing-memory", "movie-file"] {
        let response = app(state.clone())
            .oneshot(local(
                Request::builder()
                    .uri(format!("/thumbnails/{id}?size=256"))
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }
}

#[tokio::test]
async fn get_thumbnail_without_bearer_is_unauthorized_on_lan() {
    let (mut state, dir) = test_state_with_thumbnails().await;
    state.lan_enabled = true;
    let photo = dir.path().join("holiday.jpg");
    std::fs::copy(memories_fixture("holiday.jpg"), &photo).expect("copy");
    seed_memory_item(&state, "mem-lan", &photo, MemoryMediaKind::Photo).await;

    let response = app(state)
        .oneshot(
            Request::builder()
                .uri("/thumbnails/mem-lan?size=256")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn get_thumbnail_percent_encodes_memory_id() {
    let (state, dir) = test_state_with_thumbnails().await;
    let id = "memory:lib:café.jpg";
    let photo = dir.path().join("cafe.jpg");
    std::fs::copy(memories_fixture("holiday.jpg"), &photo).expect("copy");
    seed_memory_item(&state, id, &photo, MemoryMediaKind::Photo).await;

    let response = app(state)
        .oneshot(local(
            Request::builder()
                .uri(format!("/thumbnails/{}?size=256", encode_path_segment(id)))
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
}
