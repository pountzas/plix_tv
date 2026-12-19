# Plix TV

Self-hosted media for your home network: a Rust [media server](crates/media-server/README.md) runs as a sidecar of the [Windows desktop](apps/desktop/README.md) app (Tauri). The [phone app](apps/mobile/README.md) (Expo) and [Android TV app](apps/android-tv/README.md) (Kotlin) discover the server on the LAN, pair with a PIN, browse your library, and play. The phone can send playback to the TV.

[![CI](https://github.com/pountzas/plix_tv/actions/workflows/ci.yml/badge.svg)](https://github.com/pountzas/plix_tv/actions/workflows/ci.yml)
[![Releases](https://img.shields.io/github/v/release/pountzas/plix_tv?label=latest)](https://github.com/pountzas/plix_tv/releases)

*Design mockups — desktop library*

<img src="docs/images/desktop-library.png" alt="Desktop Plix TV Movies library with poster grid and sidebar navigation" width="100%" />

## Screenshots

*Design mockups*

| Desktop | Mobile | Android TV |
| --- | --- | --- |
| <img src="docs/images/desktop-movie-detail.png" alt="Desktop movie detail with versions list and sidebar" width="320" /> | <img src="docs/images/mobile-library.png" alt="Phone Movies library with poster grid" width="160" /> <img src="docs/images/mobile-show-detail.png" alt="Phone show detail with episode list" width="160" /> | <img src="docs/images/tv-home.png" alt="Android TV home with continue watching and libraries" width="280" /> |
| Movie detail | Library and show detail | Home |
| | <img src="docs/images/mobile-devices.png" alt="Phone Devices screen with server PIN and connected devices" width="160" /> | <img src="docs/images/tv-show-detail.png" alt="Android TV show detail with season rows" width="280" /> |
| | Devices | Show detail |

## Features

- **LAN library** — Movies and TV from folders you choose on the PC; browse from phone and TV.
- **Pairing with PIN** — First connect uses a short PIN; trusted devices stay paired.
- **Direct play, remux, and HLS** — Play compatible files as-is; remux or transcode when needed.
- **Play on TV** — Start on the phone and continue on Android TV over the LAN.
- **Memories** — Save moments while watching and revisit them later.
- **Watch on** — Links for where titles stream (region and provider preferences).

## Apps

| Path | Role | Docs |
| --- | --- | --- |
| [`apps/desktop`](apps/desktop/README.md) | Tauri shell, library UI, tray, sidecar host | [README](apps/desktop/README.md) |
| [`apps/mobile`](apps/mobile/README.md) | Expo Android phone client | [README](apps/mobile/README.md) |
| [`apps/android-tv`](apps/android-tv/README.md) | Kotlin Android TV client (Media3) | [README](apps/android-tv/README.md) |
| [`crates/media-server`](crates/media-server/README.md) | HTTP API, scan, stream, pairing | [README](crates/media-server/README.md) |
| [`packages/api-spec`](packages/api-spec/openapi.yaml) | OpenAPI contract shared by clients | [openapi.yaml](packages/api-spec/openapi.yaml) |

## Download

Installers and APKs are on [GitHub Releases](https://github.com/pountzas/plix_tv/releases).

- **Phone** — `mobile-v1.2.0` includes `plix-mobile-1.2.0.apk`.
- **Android TV** — `android-tv-v0.6.0` includes `android-tv-release.apk`.
- **Desktop** — `desktop-v0.4.0` has no installer assets yet ([#358](https://github.com/pountzas/plix_tv/issues/358)); build from source or use an older tag when an installer is attached.

## Development

Optional local **pre-commit** hooks (Rust `rustfmt` + Clippy per staged `*.rs` file) are documented in [scripts/hooks/README.md](scripts/hooks/README.md). Enable with `./scripts/hooks/install-git-hooks.ps1`.

CI on pull requests runs:

```bash
cargo test --workspace
```

In each JavaScript/TypeScript package (`apps/desktop`, `apps/mobile`, `packages/api-spec`, `packages/watch-providers`):

```bash
npm ci
npm test
```

Android TV unit tests:

```bash
./gradlew :android-tv:testDebugUnitTest
```

Place Windows sidecar binaries (`media-server`, `ffmpeg`, `ffprobe`, `mpv`) before `tauri dev` / `tauri build` — see [apps/desktop/src-tauri/binaries/README.md](apps/desktop/src-tauri/binaries/README.md).

## Designs

Interactive UI designs live in Paper (private — you need access to Nikos's Paper account):

- [Mobile](https://app.paper.design/file/01M7QWB0RP4G1KB9J1NZ186W1Y) — phone app screens.
- [Desktop](https://app.paper.design/file/01M7QXAPJG0FED6FTKEYTAPC7B) — Windows desktop app views.
- [Android TV](https://app.paper.design/file/01M7QYD1R9RNG7HZDAWF1SGVWE) — TV app screens.

Artboard-to-issue mapping: [#81](https://github.com/pountzas/plix_tv/issues/81) and [#170](https://github.com/pountzas/plix_tv/issues/170).

Committed PNGs in [`docs/images/`](docs/images/README.md) are resized exports for the README only.

## Docs

- [Release workflow notes](docs/release.md)
- [Implementation plans](docs/plans/README.md)
- [Greek watch providers (TMDB)](docs/tmdb-gr-watch-providers.md)