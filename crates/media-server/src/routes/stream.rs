use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use sqlx::Row;
use tokio::io::{AsyncReadExt, AsyncSeekExt, SeekFrom};
use tokio_util::io::ReaderStream;

use crate::AppState;

pub async fn stream_media(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Response {
    match stream_media_inner(&state, &id, &headers).await {
        Ok(response) => response,
        Err(status) => status.into_response(),
    }
}

async fn stream_media_inner(
    state: &AppState,
    id: &str,
    headers: &HeaderMap,
) -> Result<Response, StatusCode> {
    let row = sqlx::query("SELECT path FROM media_files WHERE id = ?")
        .bind(id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let row = if let Some(row) = row {
        row
    } else {
        let track = sqlx::query("SELECT path FROM tracks WHERE id = ?")
            .bind(id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        let Some(track) = track else {
            return Err(StatusCode::NOT_FOUND);
        };
        track
    };
    let path: String = row
        .try_get("path")
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let mut file = tokio::fs::File::open(&path)
        .await
        .map_err(|_| StatusCode::NOT_FOUND)?;

    let file_len = file
        .metadata()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .len();

    let range_header = headers
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok());

    match range_header {
        None => {
            let stream = ReaderStream::new(file);
            Ok((
                StatusCode::OK,
                [
                    (header::CONTENT_LENGTH, file_len.to_string()),
                    (header::ACCEPT_RANGES, "bytes".to_string()),
                ],
                Body::from_stream(stream),
            )
                .into_response())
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
            Ok((
                StatusCode::PARTIAL_CONTENT,
                [
                    (header::CONTENT_RANGE, content_range),
                    (header::CONTENT_LENGTH, len.to_string()),
                    (header::ACCEPT_RANGES, "bytes".to_string()),
                ],
                Body::from_stream(stream),
            )
                .into_response())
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
