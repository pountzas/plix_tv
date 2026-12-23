use axum::http::{header, HeaderName, Method};
use axum::middleware;
use axum::routing::{delete, get, patch, post, put};
use axum::Router;
use tower_http::cors::{AllowOrigin, Any, CorsLayer, ExposeHeaders};

use crate::auth;
use crate::routes::{
    catalog, episodes, events, greek_free_tv, health, images, libraries, media_access, memories,
    music, pairing, playback, progress, scan, server, shows, stream, thumbnails, transcode,
    updates, versions, watch_providers,
};
use crate::AppState;

fn cors_methods() -> [Method; 6] {
    [
        Method::GET,
        Method::POST,
        Method::PUT,
        Method::PATCH,
        Method::DELETE,
        Method::OPTIONS,
    ]
}

fn lan_cors_layer() -> CorsLayer {
    CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(cors_methods())
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            header::ACCEPT,
            HeaderName::from_static("range"),
        ])
        .expose_headers(ExposeHeaders::list([
            header::CONTENT_RANGE,
            header::ACCEPT_RANGES,
            header::CONTENT_TYPE,
        ]))
}

fn loopback_cors_layer() -> CorsLayer {
    let origins = auth::trusted_desktop_origin_header_values();
    CorsLayer::new()
        .allow_origin(AllowOrigin::list(origins))
        .allow_methods(cors_methods())
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            header::ACCEPT,
            HeaderName::from_static("range"),
        ])
        .expose_headers(ExposeHeaders::list([
            header::CONTENT_RANGE,
            header::ACCEPT_RANGES,
            header::CONTENT_TYPE,
        ]))
}

fn cors_layer(lan_enabled: bool) -> CorsLayer {
    if lan_enabled {
        lan_cors_layer()
    } else {
        loopback_cors_layer()
    }
}

#[allow(clippy::too_many_lines)] // Router wiring is intentionally one function for route overview.
#[allow(clippy::needless_pass_by_value)] // `state` is cloned into middleware layers and `with_state`.
pub fn app(state: AppState) -> Router {
    playback::spawn_idle_sweeper(state.clone());

    let public = Router::new()
        .route("/health", get(health::health))
        .route("/api/pairing/start", post(pairing::start_pairing))
        .route("/api/pairing/complete", post(pairing::complete_pairing));

    let ticket_media = Router::new()
        .route("/images/{id}", get(images::get_image))
        .route("/stream/{id}", get(stream::stream_media))
        .route(
            "/transcode/{sessionId}/master.m3u8",
            get(transcode::master_playlist),
        )
        .route(
            "/transcode/{sessionId}/{segment}",
            get(transcode::hls_segment),
        )
        .route("/api/devices/{id}/events", get(events::device_events))
        .route(
            "/api/devices/{id}/events/poll",
            get(events::device_events_poll),
        )
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            auth::require_bearer_or_media_ticket,
        ));

    let protected = Router::new()
        .route("/api/server", get(server::get_server))
        .route(
            "/api/libraries",
            get(libraries::list_libraries_handler).post(libraries::create_library),
        )
        .route(
            "/api/libraries/{id}",
            patch(libraries::patch_library_handler)
                .put(libraries::put_library_handler)
                .delete(libraries::delete_library_handler),
        )
        .route("/api/movies", get(catalog::list_movies_handler))
        .route("/api/movies/{id}", get(catalog::get_movie_detail_handler))
        .route(
            "/api/movies/{id}/versions",
            get(versions::list_movie_versions_handler),
        )
        .route(
            "/api/movies/{id}/watch-providers",
            get(watch_providers::get_movie_watch_providers_handler),
        )
        .route("/api/shows", get(shows::list_shows_handler))
        .route("/api/shows/{id}", get(shows::get_show_handler))
        .route(
            "/api/shows/{id}/watch-providers",
            get(watch_providers::get_show_watch_providers_handler),
        )
        .route(
            "/api/shows/{id}/episodes",
            get(shows::list_show_episodes_handler),
        )
        .route("/api/music/artists", get(music::list_artists_handler))
        .route("/api/music/albums", get(music::list_albums_handler))
        .route("/api/music/tracks", get(music::list_tracks_handler))
        .route("/api/memories", get(memories::list_memories_handler))
        .route(
            "/api/greek-free-tv/channels",
            get(greek_free_tv::list_greek_free_tv_channels_handler),
        )
        .route(
            "/api/greek-free-tv/player-selector-config",
            get(greek_free_tv::get_player_selector_config_handler),
        )
        .route(
            "/api/libraries/{id}/scan",
            get(scan::get_library_scan_handler).post(scan::scan_library_handler),
        )
        .route(
            "/api/playback/session",
            post(playback::create_playback_session),
        )
        .route(
            "/api/playback/session/{sessionId}",
            delete(playback::delete_playback_session),
        )
        .route(
            "/api/playback/{sessionId}/command",
            post(playback::playback_command),
        )
        .route(
            "/api/playback/{sessionId}/position",
            get(progress::get_session_position).put(progress::put_session_position),
        )
        .route(
            "/api/progress/{mediaId}",
            get(progress::get_progress_handler).put(progress::put_progress_handler),
        )
        .route(
            "/api/continue-watching",
            get(progress::list_continue_watching_handler),
        )
        .route("/api/episodes/{id}", get(shows::get_episode_detail_handler))
        .route(
            "/api/episodes/{id}/versions",
            get(versions::list_episode_versions_handler),
        )
        .route(
            "/api/episodes/{id}/next",
            get(episodes::get_next_episode_handler),
        )
        .route("/thumbnails/{id}", get(thumbnails::get_thumbnail))
        .route("/api/updates/{app}", get(updates::get_update_manifest))
        .route(
            "/updates/{app}/{fileName}",
            get(updates::download_update_file),
        )
        .route("/api/devices", get(pairing::list_devices_handler))
        .route("/api/devices/{id}", delete(pairing::delete_device_handler))
        .route(
            "/api/devices/{id}/capabilities",
            put(pairing::put_device_capabilities),
        )
        .route(
            "/api/devices/{id}/admin",
            patch(pairing::patch_device_admin_handler),
        )
        .route(
            "/api/devices/{id}/parental-limit",
            patch(pairing::patch_parental_limit_handler),
        )
        .route("/api/media-access", post(media_access::post_media_access))
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            auth::require_bearer,
        ))
        .merge(ticket_media);

    let router = public.merge(protected).with_state(state.clone());

    router.layer(cors_layer(state.lan_enabled))
}
