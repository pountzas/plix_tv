# Plix TV — Android TV (future)

This folder is a **placeholder** for the Kotlin **Android TV** client planned in **Slice 4**.

## Status (Slice 1)

- No Gradle project or Media3 player is scaffolded yet.
- Shared REST shapes are documented in [`packages/api-spec/openapi.yaml`](../../packages/api-spec/openapi.yaml).

## Prerequisites (later slices)

1. Complete **Slice 2** (LAN, PIN **pairing**, bearer tokens).
2. Scaffold the TV app with JUnit tests first, then Media3 playback.

## Planned stack

- **Kotlin** + **Media3** for direct play of `GET /stream/{id}` with HTTP Range
- Pairing flow aligned with Slice 2 `/api/pairing/*` routes (added to OpenAPI in Slice 2)
- Phone-to-TV casting hooks arrive in **Slice 5** (`targetDeviceId` on playback session)

The Expo phone client lives under `apps/mobile/` — keep TV and phone apps separate.
