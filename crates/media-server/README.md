# media-server

The server binary reads these environment variables:

- `PLIX_DB_PATH` — sqlite file. Defaults to `media.db`.
- `PLIX_UPDATES_DIR` — OTA manifests and APKs (`android-tv/`, `mobile/`). Defaults to `updates/` beside the database file.
- `PLIX_LAN_ENABLED` — `1` or `true` listens on all interfaces. Anything else stays on loopback.
- `TMDB_API_KEY` — TMDB v4 API Read Access Token, the long `eyJ…` JWT from the TMDB API settings. The short v3 API key is rejected with HTTP 401 and posters stay empty. Do not commit this value.
