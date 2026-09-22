# Plix TV — Mobile (future)

This folder is a **placeholder** for the Expo Android phone client planned in **Slice 3**.

## Status (Slice 1)

- No Expo app is scaffolded yet.
- HTTP contracts live in [`packages/api-spec/openapi.yaml`](../../packages/api-spec/openapi.yaml).
- Desktop types mirror the spec in [`apps/desktop/src/api/types.ts`](../desktop/src/api/types.ts).

## Prerequisites (later slices)

1. Complete **Slice 2** (LAN bind, PIN **pairing**, device tokens).
2. Implement `apps/mobile` as an HTTP client of the shared OpenAPI spec.

## Planned stack

- **Expo** (Android phone first)
- Pairing UI + secure token storage
- Catalog browse and playback against the desktop sidecar

Do not add Gradle, Kotlin, or native modules here — Android TV is a separate app under `apps/android-tv/`.
