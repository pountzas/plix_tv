use axum::Json;
use serde::Serialize;

/// Must stay in sync with `packages/api-spec/openapi.yaml` `info.version`.
pub const API_VERSION: &str = "0.3.0-slice3";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerInfoResponse {
    pub name: String,
    pub version: &'static str,
    pub api_version: &'static str,
}

pub async fn get_server() -> Json<ServerInfoResponse> {
    Json(ServerInfoResponse {
        name: crate::server_identity::server_display_name(),
        version: env!("CARGO_PKG_VERSION"),
        api_version: API_VERSION,
    })
}
