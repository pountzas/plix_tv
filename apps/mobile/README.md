# Plix TV — Mobile (Expo)

Expo TypeScript Android phone client for the Plix TV LAN media server (Slice 3).

## Stack

- **Expo SDK 57** (`blank-typescript` template)
- **Vitest** for `PlixClient` unit tests (`npm test`)
- HTTP client in `src/api/` against the desktop sidecar OpenAPI contracts

## Scripts

```bash
npm start          # Expo dev server
npm run android    # Open on Android / emulator
npm test           # Vitest (PlixClient)
```

## PlixClient

`createClient({ baseUrl, fetchImpl?, token })` implements:

| Method | HTTP |
|--------|------|
| `completePairing` | `POST /api/pairing/complete` (no auth) |
| `listMovies` | `GET /api/movies` + Bearer token |
| `createPlaybackSession` | `POST /api/playback/session` + Bearer |
| `putProgress` | `PUT /api/progress/{mediaId}` + Bearer |
| `getProgress` | `GET /api/progress/{mediaId}` (404 → `null`) |

## Notes

- Phone client only — Android TV lives under `apps/android-tv/`.
- Spec: [`packages/api-spec/openapi.yaml`](../../packages/api-spec/openapi.yaml).
- LAN discovery type is `_plix._tcp` (name `Plix`). `pickServer` in `src/discovery/` chooses that service; pairing PIN is unchanged.
