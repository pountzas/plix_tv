use std::path::{Path, PathBuf};
use std::time::{Duration, UNIX_EPOCH};

use axum::body::Body;
use axum::extract::{Path as AxumPath, Query, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use exif::{In, Reader, Tag};
use image::imageops::FilterType;
use image::{DynamicImage, ImageEncoder, RgbImage};
use media_core::MemoryMediaKind;
use media_db::get_memory_item;
use serde::Deserialize;
use tokio::task::spawn_blocking;

use crate::thumbnail_cache::thumbnail_cache_key;
use crate::tools::{bundled_dir, resolve_tool};
use crate::AppState;

const ALLOWED_SIZES: [u32; 3] = [128, 256, 512];
const DEFAULT_SIZE: u32 = 256;
const FFMPEG_FRAME_TIMEOUT: Duration = Duration::from_secs(15);
const PLACEHOLDER_PIXEL_BASE: [u8; 3] = [40, 44, 52];

#[derive(Debug, Deserialize)]
pub struct ThumbnailQuery {
    size: Option<String>,
}

struct GeneratedThumbnail {
    bytes: Vec<u8>,
    cacheable: bool,
}

pub async fn get_thumbnail(
    State(state): State<AppState>,
    AxumPath(id): AxumPath<String>,
    Query(query): Query<ThumbnailQuery>,
) -> Response {
    match get_thumbnail_inner(&state, &id, &query).await {
        Ok(response) => response,
        Err(status) => status.into_response(),
    }
}

async fn get_thumbnail_inner(
    state: &AppState,
    id: &str,
    query: &ThumbnailQuery,
) -> Result<Response, StatusCode> {
    let size_px = parse_thumbnail_size(query.size.as_deref())?;

    let item = get_memory_item(&state.pool, id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let Some(item) = item else {
        return Err(StatusCode::NOT_FOUND);
    };

    let path = PathBuf::from(&item.path);
    if !path.is_file() {
        return Err(StatusCode::NOT_FOUND);
    }

    let (source_len, source_mtime) = file_fingerprint(&path).map_err(|_| StatusCode::NOT_FOUND)?;
    let cache_key = thumbnail_cache_key(id, size_px, source_len, source_mtime);

    if let Some(bytes) = state.thumbnails.get(&cache_key) {
        return Ok(jpeg_response(bytes));
    }

    let video_frame = if item.media_kind == MemoryMediaKind::Video {
        let _ffmpeg_permit = state
            .thumbnails
            .ffmpeg_permits()
            .acquire()
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

        if let Some(bytes) = state.thumbnails.get(&cache_key) {
            return Ok(jpeg_response(bytes));
        }

        let ffmpeg = state
            .thumbnail_ffmpeg_bin
            .clone()
            .unwrap_or_else(|| resolve_tool("ffmpeg", bundled_dir().as_deref()));
        ffmpeg_frame_bytes(&ffmpeg, &path).await
    } else {
        None
    };

    let _permit = state
        .thumbnails
        .gen_permits()
        .acquire()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    if let Some(bytes) = state.thumbnails.get(&cache_key) {
        return Ok(jpeg_response(bytes));
    }

    let media_kind = item.media_kind;
    let path_for_blocking = path.clone();
    let thumbs = state.thumbnails.clone();

    let generated = spawn_blocking(move || {
        generate_thumbnail_bytes(
            &path_for_blocking,
            media_kind,
            size_px,
            video_frame.as_deref(),
        )
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;

    if generated.cacheable {
        thumbs.insert(cache_key, generated.bytes.clone());
    }
    Ok(jpeg_response(generated.bytes))
}

fn parse_thumbnail_size(raw: Option<&str>) -> Result<u32, StatusCode> {
    let Some(raw) = raw else {
        return Ok(DEFAULT_SIZE);
    };
    if raw.trim().is_empty() {
        return Ok(DEFAULT_SIZE);
    }
    let parsed: u32 = raw.trim().parse().map_err(|_| StatusCode::BAD_REQUEST)?;
    Ok(clamp_allowed_size(parsed))
}

pub fn clamp_allowed_size(requested: u32) -> u32 {
    if ALLOWED_SIZES.contains(&requested) {
        return requested;
    }
    let mut best = ALLOWED_SIZES[0];
    let mut best_dist = requested.abs_diff(best);
    for &candidate in &ALLOWED_SIZES[1..] {
        let dist = requested.abs_diff(candidate);
        if dist < best_dist || (dist == best_dist && candidate < best) {
            best = candidate;
            best_dist = dist;
        }
    }
    best
}

fn file_fingerprint(path: &Path) -> std::io::Result<(u64, i64)> {
    let meta = std::fs::metadata(path)?;
    let len = meta.len();
    let mtime = meta
        .modified()?
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_secs()).unwrap_or(0));
    Ok((len, mtime))
}

fn jpeg_response(bytes: Vec<u8>) -> Response {
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, "image/jpeg")],
        Body::from(bytes),
    )
        .into_response()
}

fn generate_thumbnail_bytes(
    path: &Path,
    media_kind: MemoryMediaKind,
    size_px: u32,
    prefetched_video_frame: Option<&[u8]>,
) -> Result<GeneratedThumbnail, ()> {
    let (image, used_placeholder) = match media_kind {
        MemoryMediaKind::Photo => match decode_photo_thumbnail(path) {
            Ok(img) => (img, false),
            Err(()) => (placeholder_image(), true),
        },
        MemoryMediaKind::Video => match prefetched_video_frame {
            Some(bytes) => match decode_video_frame_bytes(bytes) {
                Ok(img) => (img, false),
                Err(()) => (placeholder_image(), true),
            },
            None => (placeholder_image(), true),
        },
    };
    let fitted = resize_to_fit(image, size_px);
    let bytes = encode_jpeg(&fitted)?;
    let cacheable = match media_kind {
        MemoryMediaKind::Photo => true,
        MemoryMediaKind::Video => !used_placeholder,
    };
    Ok(GeneratedThumbnail { bytes, cacheable })
}

fn decode_photo_thumbnail(path: &Path) -> Result<DynamicImage, ()> {
    let bytes = std::fs::read(path).map_err(|_| ())?;
    let mut img = image::load_from_memory(&bytes).map_err(|_| ())?;
    let orientation = read_exif_orientation(path).unwrap_or(1);
    img = apply_exif_orientation(img, orientation);
    Ok(img)
}

fn read_exif_orientation(path: &Path) -> Option<u16> {
    let file = std::fs::File::open(path).ok()?;
    let mut bufreader = std::io::BufReader::new(file);
    let exif = Reader::new().read_from_container(&mut bufreader).ok()?;
    let field = exif.get_field(Tag::Orientation, In::PRIMARY)?;
    field.value.get_uint(0).and_then(|v| u16::try_from(v).ok())
}

#[allow(clippy::match_same_arms)] // Unknown EXIF orientations fall through like identity (arm 1).
pub fn apply_exif_orientation(img: DynamicImage, orientation: u16) -> DynamicImage {
    use image::imageops;
    match orientation {
        1 => img,
        2 => image::DynamicImage::ImageRgba8(imageops::flip_horizontal(&img.to_rgba8())),
        3 => image::DynamicImage::ImageRgba8(imageops::rotate180(&img.to_rgba8())),
        4 => image::DynamicImage::ImageRgba8(imageops::flip_vertical(&img.to_rgba8())),
        5 => image::DynamicImage::ImageRgba8(imageops::rotate90(&imageops::flip_horizontal(
            &img.to_rgba8(),
        ))),
        6 => image::DynamicImage::ImageRgba8(imageops::rotate90(&img.to_rgba8())),
        7 => image::DynamicImage::ImageRgba8(imageops::rotate270(&imageops::flip_horizontal(
            &img.to_rgba8(),
        ))),
        8 => image::DynamicImage::ImageRgba8(imageops::rotate270(&img.to_rgba8())),
        _ => img,
    }
}

#[allow(
    clippy::cast_possible_truncation,
    clippy::cast_precision_loss,
    clippy::cast_sign_loss
)] // Scale factors come from `image` crate dimensions and floating ratios.
fn resize_to_fit(img: DynamicImage, max_edge: u32) -> DynamicImage {
    let (w, h) = (img.width(), img.height());
    let longest = w.max(h);
    if longest <= max_edge {
        return img;
    }
    let ratio = max_edge as f32 / longest as f32;
    let nw = (w as f32 * ratio).round().max(1.0) as u32;
    let nh = (h as f32 * ratio).round().max(1.0) as u32;
    img.resize(nw, nh, FilterType::Triangle)
}

fn encode_jpeg(img: &DynamicImage) -> Result<Vec<u8>, ()> {
    let rgb = img.to_rgb8();
    let mut out = Vec::new();
    let mut cursor = std::io::Cursor::new(&mut out);
    let encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut cursor, 85);
    encoder
        .write_image(
            rgb.as_raw(),
            rgb.width(),
            rgb.height(),
            image::ExtendedColorType::Rgb8,
        )
        .map_err(|_| ())?;
    Ok(out)
}

pub async fn ffmpeg_frame_bytes(ffmpeg: &Path, video_path: &Path) -> Option<Vec<u8>> {
    let mut run = tokio::process::Command::new(ffmpeg);
    run.args([
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-ss",
        "0",
        "-i",
    ]);
    run.arg(video_path);
    run.args(["-vframes", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "-"]);
    run.kill_on_drop(true);
    let run = run.output();
    match tokio::time::timeout(FFMPEG_FRAME_TIMEOUT, run).await {
        Ok(Ok(out)) if out.status.success() && !out.stdout.is_empty() => Some(out.stdout),
        _ => None,
    }
}

fn decode_video_frame_bytes(bytes: &[u8]) -> Result<DynamicImage, ()> {
    image::load_from_memory(bytes).map_err(|_| ())
}

/// Synchronous ffmpeg frame extract for tests and diagnostics.
#[allow(clippy::result_unit_err)] // Test helper maps ffmpeg/decode failures to a single `()` error.
pub fn extract_video_frame_with(ffmpeg: &Path, video_path: &Path) -> Result<DynamicImage, ()> {
    let output = std::process::Command::new(ffmpeg)
        .args([
            "-hide_banner",
            "-loglevel",
            "error",
            "-nostdin",
            "-ss",
            "0",
            "-i",
        ])
        .arg(video_path)
        .args(["-vframes", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "-"])
        .output()
        .map_err(|_| ())?;
    if !output.status.success() || output.stdout.is_empty() {
        return Err(());
    }
    decode_video_frame_bytes(&output.stdout)
}

#[must_use]
pub fn is_placeholder_thumbnail_jpeg(bytes: &[u8]) -> bool {
    let Ok(img) = image::load_from_memory(bytes) else {
        return false;
    };
    if img.width() != 128 || img.height() != 128 {
        return false;
    }
    let rgb = img.to_rgb8();
    let px = rgb.get_pixel(0, 0);
    px.0.iter()
        .zip(PLACEHOLDER_PIXEL_BASE.iter())
        .all(|(actual, expected)| actual.abs_diff(*expected) <= 8)
}

fn placeholder_image() -> DynamicImage {
    let img = RgbImage::from_pixel(128, 128, image::Rgb([40, 44, 52]));
    DynamicImage::ImageRgb8(img)
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::{apply_exif_orientation, clamp_allowed_size};
    use image::{DynamicImage, RgbImage};

    #[test]
    fn clamp_size_snaps_to_nearest_allowed() {
        assert_eq!(clamp_allowed_size(256), 256);
        assert_eq!(clamp_allowed_size(200), 256);
        assert_eq!(clamp_allowed_size(100), 128);
        assert_eq!(clamp_allowed_size(600), 512);
    }

    #[test]
    fn orientation_six_rotates_dimensions() {
        let wide = DynamicImage::ImageRgb8(RgbImage::new(400, 200));
        let rotated = apply_exif_orientation(wide, 6);
        assert_eq!(rotated.width(), 200);
        assert_eq!(rotated.height(), 400);
    }

    #[test]
    fn extract_video_frame_with_missing_binary_fails() {
        let err = super::extract_video_frame_with(
            Path::new(r"Z:\__plix_thumbnails_test__\missing-ffmpeg.exe"),
            Path::new("clip.mp4"),
        );
        assert!(err.is_err());
    }
}
