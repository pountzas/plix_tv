#![allow(
    clippy::expect_used,
    clippy::unwrap_used,
    clippy::panic,
    clippy::too_many_lines,
    clippy::items_after_statements,
    clippy::unreadable_literal,
    clippy::cast_possible_truncation,
    clippy::cast_possible_wrap,
    clippy::cast_precision_loss,
    clippy::used_underscore_binding
)] // Integration tests assert HTTP/DB behavior with expect/unwrap and long fixtures.
use std::io::Cursor;
use std::sync::Arc;
use std::time::{Duration, Instant};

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
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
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
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(options)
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
            hidden: false,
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

fn write_tiny_jpeg(path: &std::path::Path) {
    let img = RgbImage::new(64, 48);
    let mut raw = Vec::new();
    let encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut raw, 80);
    encoder
        .write_image(
            img.as_raw(),
            img.width(),
            img.height(),
            image::ExtendedColorType::Rgb8,
        )
        .expect("jpeg");
    std::fs::write(path, raw).expect("write frame jpeg");
}

fn slow_ffmpeg_stub(
    stub_path: &std::path::Path,
    frame_jpeg: &std::path::Path,
    delay: Duration,
) -> std::path::PathBuf {
    #[cfg(windows)]
    {
        let pings = delay.as_secs().saturating_add(2).max(3);
        let script = format!(
            "@echo off\r\nping -n {pings} 127.0.0.1 >nul\r\ntype \"{}\"\r\n",
            frame_jpeg.display()
        );
        std::fs::write(stub_path, script).expect("slow ffmpeg stub");
        stub_path.to_path_buf()
    }
    #[cfg(not(windows))]
    {
        use std::os::unix::fs::PermissionsExt;
        let script = format!(
            "#!/bin/sh\nsleep {}\ncat \"{}\"\n",
            delay.as_secs().max(1),
            frame_jpeg.display()
        );
        std::fs::write(stub_path, script).expect("slow ffmpeg stub");
        std::fs::set_permissions(stub_path, std::fs::Permissions::from_mode(0o755))
            .expect("chmod slow ffmpeg stub");
        stub_path.to_path_buf()
    }
}

#[test]
fn get_thumbnail_limits_concurrent_ffmpeg_extractions() {
    tokio::runtime::Builder::new_multi_thread()
        .worker_threads(8)
        .enable_all()
        .build()
        .expect("tokio runtime")
        .block_on(get_thumbnail_limits_concurrent_ffmpeg_extractions_async());
}

async fn get_thumbnail_limits_concurrent_ffmpeg_extractions_async() {
    let (state, dir) = test_state_with_thumbnails().await;
    let frame = dir.path().join("frame.jpg");
    write_tiny_jpeg(&frame);
    let photo = dir.path().join("holiday.jpg");
    std::fs::copy(memories_fixture("holiday.jpg"), &photo).expect("copy");
    let first_video = dir.path().join("slow-clip-0.mp4");
    std::fs::copy(memories_fixture("clip.mp4"), &first_video).expect("copy");
    seed_memory_item(
        &state,
        "mem-ffmpeg-cap-0",
        &first_video,
        MemoryMediaKind::Video,
    )
    .await;
    for i in 1..3 {
        let video = dir.path().join(format!("slow-clip-{i}.mp4"));
        std::fs::copy(memories_fixture("clip.mp4"), &video).expect("copy");
        upsert_memory_item(
            &state.pool,
            &MemoryItemRecord {
                id: format!("mem-ffmpeg-cap-{i}"),
                library_id: "lib-mem".to_string(),
                path: video.to_str().expect("utf8 path").to_string(),
                media_kind: MemoryMediaKind::Video,
                taken_at: None,
                width: None,
                height: None,
                duration_ms: None,
            },
            1,
        )
        .await
        .expect("extra video memory");
    }
    upsert_memory_item(
        &state.pool,
        &MemoryItemRecord {
            id: "mem-photo-during-ffmpeg-cap".to_string(),
            library_id: "lib-mem".to_string(),
            path: photo.to_str().expect("utf8 path").to_string(),
            media_kind: MemoryMediaKind::Photo,
            taken_at: None,
            width: None,
            height: None,
            duration_ms: None,
        },
        1,
    )
    .await
    .expect("photo memory");

    let mut shared_state = state;
    shared_state.thumbnail_ffmpeg_bin = Some(slow_ffmpeg_stub(
        &dir.path().join("slow-ffmpeg-shared.cmd"),
        &frame,
        Duration::from_secs(3),
    ));
    let permit_cache = shared_state.thumbnails.clone();
    let service = app(shared_state);

    let monitor_cache = permit_cache.clone();
    let permit_monitor = tokio::spawn(async move {
        let mut min_available = 2usize;
        let deadline = Instant::now() + Duration::from_secs(15);
        while Instant::now() < deadline {
            min_available = min_available.min(monitor_cache.ffmpeg_permits().available_permits());
            if min_available == 0 {
                break;
            }
            tokio::time::sleep(Duration::from_millis(25)).await;
        }
        min_available
    });

    let mut video_handles = Vec::new();
    for i in 0..3 {
        let service = service.clone();
        video_handles.push(tokio::spawn(async move {
            service
                .oneshot(local(
                    Request::builder()
                        .uri(format!("/thumbnails/mem-ffmpeg-cap-{i}?size=256"))
                        .body(Body::empty())
                        .unwrap(),
                ))
                .await
                .expect("video thumbnail")
        }));
    }

    let ffmpeg_permits = permit_cache.ffmpeg_permits();
    let deadline = Instant::now() + Duration::from_secs(5);
    while ffmpeg_permits.available_permits() != 0 && Instant::now() < deadline {
        tokio::task::yield_now().await;
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    assert_eq!(
        ffmpeg_permits.available_permits(),
        0,
        "three concurrent video extractions must exhaust ffmpeg permits (limit 2)"
    );

    let started = Instant::now();
    let photo_response = service
        .oneshot(local(
            Request::builder()
                .uri("/thumbnails/mem-photo-during-ffmpeg-cap?size=256")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .expect("photo thumbnail");
    let photo_elapsed = started.elapsed();

    assert_eq!(photo_response.status(), StatusCode::OK);
    assert!(
        photo_elapsed < Duration::from_secs(2),
        "photo thumbnail waited {photo_elapsed:?} while ffmpeg work runs"
    );

    for handle in video_handles {
        let response = tokio::time::timeout(Duration::from_secs(30), handle)
            .await
            .expect("video thumbnail timed out")
            .expect("video join");
        assert_eq!(response.status(), StatusCode::OK);
    }

    let min_available = permit_monitor.await.expect("permit monitor join");
    assert_eq!(
        min_available, 0,
        "three concurrent video extractions must exhaust ffmpeg permits (limit 2)"
    );
}

#[tokio::test]
async fn get_thumbnail_slow_video_ffmpeg_does_not_hold_generation_permit() {
    let (mut state, dir) = test_state_with_thumbnails().await;
    let frame = dir.path().join("frame.jpg");
    write_tiny_jpeg(&frame);
    state.thumbnail_ffmpeg_bin = Some(slow_ffmpeg_stub(
        &dir.path().join("slow-ffmpeg.cmd"),
        &frame,
        Duration::from_secs(3),
    ));

    let video = dir.path().join("slow-clip.mp4");
    std::fs::copy(memories_fixture("clip.mp4"), &video).expect("copy");
    let photo = dir.path().join("holiday.jpg");
    std::fs::copy(memories_fixture("holiday.jpg"), &photo).expect("copy");
    seed_memory_item(&state, "mem-slow-video", &video, MemoryMediaKind::Video).await;
    upsert_memory_item(
        &state.pool,
        &MemoryItemRecord {
            id: "mem-photo-while-video".to_string(),
            library_id: "lib-mem".to_string(),
            path: photo.to_str().expect("utf8 path").to_string(),
            media_kind: MemoryMediaKind::Photo,
            taken_at: None,
            width: None,
            height: None,
            duration_ms: None,
        },
        1,
    )
    .await
    .expect("photo memory");

    let state = Arc::new(state);
    let video_state = (*state).clone();
    let video_handle = tokio::spawn(async move {
        app(video_state)
            .oneshot(local(
                Request::builder()
                    .uri("/thumbnails/mem-slow-video?size=256")
                    .body(Body::empty())
                    .unwrap(),
            ))
            .await
            .expect("video thumbnail")
    });

    let permits = state.thumbnails.gen_permits();
    let max_permits = permits.available_permits();
    tokio::time::sleep(Duration::from_millis(500)).await;
    assert_eq!(
        permits.available_permits(),
        max_permits,
        "ffmpeg extraction must not consume thumbnail generation permits"
    );

    let started = Instant::now();
    let photo_response = app((*state).clone())
        .oneshot(local(
            Request::builder()
                .uri("/thumbnails/mem-photo-while-video?size=256")
                .body(Body::empty())
                .unwrap(),
        ))
        .await
        .expect("photo thumbnail");
    let photo_elapsed = started.elapsed();

    assert_eq!(photo_response.status(), StatusCode::OK);
    assert!(
        photo_elapsed < Duration::from_secs(2),
        "photo thumbnail waited {photo_elapsed:?}; ffmpeg must not hold a generation permit"
    );

    let video_response = tokio::time::timeout(Duration::from_secs(30), video_handle)
        .await
        .expect("video thumbnail timed out")
        .expect("video join");
    assert_eq!(video_response.status(), StatusCode::OK);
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
            hidden: false,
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
