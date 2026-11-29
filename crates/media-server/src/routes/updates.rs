use std::path::Path;

use axum::extract::{Path as AxumPath, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::{Deserialize, Serialize};
use tokio::fs;

use crate::routes::stream::serve_local_file;
use crate::AppState;

const ALLOWED_APPS: &[&str] = &["android-tv", "mobile"];

const APK_CONTENT_TYPE: &str = "application/vnd.android.package-archive";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateManifest {
    pub version_name: String,
    pub version_code: u64,
    pub sha256: String,
    pub size: u64,
    pub file_name: String,
    pub min_sdk: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub release_notes: Option<String>,
}

fn validate_app(app: &str) -> Result<(), StatusCode> {
    if ALLOWED_APPS.contains(&app) {
        Ok(())
    } else {
        Err(StatusCode::NOT_FOUND)
    }
}

fn validate_file_name(file_name: &str) -> Result<(), StatusCode> {
    if file_name.is_empty()
        || file_name.contains('/')
        || file_name.contains('\\')
        || file_name.contains("..")
    {
        return Err(StatusCode::BAD_REQUEST);
    }
    Ok(())
}

fn app_dir(state: &AppState, app: &str) -> std::path::PathBuf {
    state.updates_dir.join(app)
}

async fn read_manifest(app_root: &Path) -> Result<Option<UpdateManifest>, StatusCode> {
    let manifest_path = app_root.join("manifest.json");
    if !manifest_path.is_file() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&manifest_path)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let manifest: UpdateManifest =
        serde_json::from_str(&raw).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    if validate_file_name(&manifest.file_name).is_err() {
        return Err(StatusCode::INTERNAL_SERVER_ERROR);
    }
    Ok(Some(manifest))
}

pub async fn get_update_manifest(
    State(state): State<AppState>,
    AxumPath(app): AxumPath<String>,
) -> Response {
    match get_update_manifest_inner(&state, &app).await {
        Ok(response) => response,
        Err(status) => status.into_response(),
    }
}

async fn get_update_manifest_inner(state: &AppState, app: &str) -> Result<Response, StatusCode> {
    validate_app(app)?;
    let root = app_dir(state, app);
    let Some(manifest) = read_manifest(&root).await? else {
        return Ok(StatusCode::NO_CONTENT.into_response());
    };
    Ok(Json(manifest).into_response())
}

pub async fn download_update_file(
    State(state): State<AppState>,
    AxumPath((app, file_name)): AxumPath<(String, String)>,
    headers: HeaderMap,
) -> Response {
    match download_update_file_inner(&state, &app, &file_name, &headers).await {
        Ok(response) => response,
        Err(status) => status.into_response(),
    }
}

async fn download_update_file_inner(
    state: &AppState,
    app: &str,
    file_name: &str,
    headers: &HeaderMap,
) -> Result<Response, StatusCode> {
    validate_app(app)?;
    validate_file_name(file_name)?;
    let root = app_dir(state, app);
    let Some(manifest) = read_manifest(&root).await? else {
        return Err(StatusCode::NOT_FOUND);
    };
    if manifest.file_name != file_name {
        return Err(StatusCode::NOT_FOUND);
    }
    let apk_path = root.join(&manifest.file_name);
    if !apk_path.is_file() {
        return Err(StatusCode::NOT_FOUND);
    }
    serve_local_file(
        &apk_path,
        headers,
        &[(header::CONTENT_TYPE, APK_CONTENT_TYPE)],
    )
    .await
}
