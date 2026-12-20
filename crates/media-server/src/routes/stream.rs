use std::path::Path as FsPath;

use axum::body::Body;
use axum::extract::{Extension, Path, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use tokio::io::{AsyncReadExt, AsyncSeekExt, SeekFrom};

use super::media_path::resolve_media_path;
use tokio_util::io::ReaderStream;

use crate::auth::{BearerDevice, TrustedLocal};
use crate::parental::{playback_allowed, viewer_policy};
use crate::AppState;

pub async fn stream_media(
    State(state): State<AppState>,
    trusted: Option<Extension<TrustedLocal>>,
    bearer: Option<Extension<BearerDevice>>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Response {
    match stream_media_inner(&state, trusted.as_ref(), bearer.as_ref(), &id, &headers).await {
        Ok(response) => response,
        Err(status) => status.into_response(),
    }
}

async fn stream_media_inner(
    state: &AppState,
    trusted: Option<&Extension<TrustedLocal>>,
    bearer: Option<&Extension<BearerDevice>>,
    id: &str,
    headers: &HeaderMap,
) -> Result<Response, StatusCode> {
    let policy = viewer_policy(&state.pool, trusted, bearer)
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?;
    if !playback_allowed(&state.pool, policy, id)
        .await
        .map_err(|()| StatusCode::INTERNAL_SERVER_ERROR)?
    {
        return Err(StatusCode::NOT_FOUND);
    }
    let Some(path) = resolve_media_path(&state.pool, id).await? else {
        return Err(StatusCode::NOT_FOUND);
    };
    serve_local_file(FsPath::new(&path), headers, &[]).await
}

/// Stream a file from disk with optional extra response headers (shared with app updates).
pub(crate) async fn serve_local_file(
    path: &FsPath,
    headers: &HeaderMap,
    extra_headers: &[(header::HeaderName, &str)],
) -> Result<Response, StatusCode> {
    let mut file = tokio::fs::File::open(path)
        .await
        .map_err(|_| StatusCode::NOT_FOUND)?;

    let file_len = file
        .metadata()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .len();

    let range_header = headers.get(header::RANGE).and_then(|v| v.to_str().ok());

    match range_header {
        None => {
            let stream = ReaderStream::new(file);
            let mut response = Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_LENGTH, file_len.to_string())
                .header(header::ACCEPT_RANGES, "bytes");
            for (name, value) in extra_headers {
                response = response.header(name, *value);
            }
            response
                .body(Body::from_stream(stream))
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
        }
        Some(range_value) => {
            let (start, end) = parse_bytes_range(range_value, file_len)?;
            let len = end - start + 1;
            file.seek(SeekFrom::Start(start))
                .await
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            let limited = file.take(len);
            let stream = ReaderStream::new(limited);

            let content_range = format!("bytes {start}-{end}/{file_len}");
            let mut response = Response::builder()
                .status(StatusCode::PARTIAL_CONTENT)
                .header(header::CONTENT_RANGE, content_range)
                .header(header::CONTENT_LENGTH, len.to_string())
                .header(header::ACCEPT_RANGES, "bytes");
            for (name, value) in extra_headers {
                response = response.header(name, *value);
            }
            response
                .body(Body::from_stream(stream))
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
        }
    }
}

/// Parse `bytes=start-end` (inclusive). Returns 416 when unsatisfiable.
fn parse_bytes_range(value: &str, file_len: u64) -> Result<(u64, u64), StatusCode> {
    let Some(spec) = value.strip_prefix("bytes=") else {
        return Err(StatusCode::RANGE_NOT_SATISFIABLE);
    };
    // Only first range unit (no multipart).
    let spec = spec.split(',').next().unwrap_or(spec).trim();

    if file_len == 0 {
        return Err(StatusCode::RANGE_NOT_SATISFIABLE);
    }

    let (start_s, end_s) = spec
        .split_once('-')
        .ok_or(StatusCode::RANGE_NOT_SATISFIABLE)?;

    if start_s.is_empty() {
        // suffix: bytes=-N
        let suffix: u64 = end_s
            .parse()
            .map_err(|_| StatusCode::RANGE_NOT_SATISFIABLE)?;
        if suffix == 0 {
            return Err(StatusCode::RANGE_NOT_SATISFIABLE);
        }
        let start = file_len.saturating_sub(suffix);
        return Ok((start, file_len - 1));
    }

    let start: u64 = start_s
        .parse()
        .map_err(|_| StatusCode::RANGE_NOT_SATISFIABLE)?;
    if start >= file_len {
        return Err(StatusCode::RANGE_NOT_SATISFIABLE);
    }

    let end = if end_s.is_empty() {
        file_len - 1
    } else {
        let end: u64 = end_s
            .parse()
            .map_err(|_| StatusCode::RANGE_NOT_SATISFIABLE)?;
        end.min(file_len - 1)
    };

    if end < start {
        return Err(StatusCode::RANGE_NOT_SATISFIABLE);
    }

    Ok((start, end))
}
