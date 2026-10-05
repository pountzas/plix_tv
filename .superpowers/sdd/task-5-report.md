# Task 5 Report — Pair/Library/Player + expo-video

**Branch:** `feat/slice-3-expo-phone`  
**Date:** 2026-10-05  
**Status:** DONE  
**Scope:** Task 5 only — Pair/Library/Player screens, `expo-video` `MediaPlayer` adapter, disabled `Play on TV`, TanStack Query for movies. Minimal screen-enum navigation in `App.tsx` (YAGNI; no Expo Router / React Navigation).

## Files changed

| Path | Action |
|------|--------|
| `apps/mobile/App.tsx` | **Modified** — boot → pair/library/player screen state + `QueryClientProvider` |
| `apps/mobile/src/screens/PairScreen.tsx` | **Created** — URL + PIN (+ device name), `deviceKind: "phone"`, save pairing |
| `apps/mobile/src/screens/LibraryScreen.tsx` | **Created** — load pairing, `useQuery` movies, navigate to player, disabled Play on TV |
| `apps/mobile/src/screens/PlayerScreen.tsx` | **Created** — `startLocalPlayback` + `VideoView`, pause → progress, unavailable errors |
| `apps/mobile/src/player/ExpoVideoPlayer.ts` | **Created** — `createExpoVideoPlayer` implements `MediaPlayer` via `replaceAsync` / `currentTime` |
| `apps/mobile/src/player/ExpoVideoPlayer.test.ts` | **Created** — load + getPositionMs (seconds → ms) |
| `apps/mobile/package.json` / `package-lock.json` | **Modified** — `expo-video` ~57.0.5, `@tanstack/react-query` ^5.104.1 |
| `apps/mobile/app.json` | **Modified** — `expo-video` config plugin (via `expo install`) |

## Behavior

- **PairScreen:** `completePairing({ pin, deviceName, deviceKind: "phone" })` → `savePairing` → Library; error text on failure.
- **LibraryScreen:** null pairing → Pair; `listMovies` via Query; tap movie → Player (`mediaKind: "movie"`). Button title exactly `Play on TV`, `disabled={true}`, comment `// Slice 5: cast protocol`.
- **PlayerScreen:** `createExpoVideoPlayer(useVideoPlayer(null))` → `startLocalPlayback`; `playingChange` (was playing → not) runs `wireProgressOnPause`; `PlaybackUnavailableError` shown (incl. transcode).
- **Adapter:** `load` → `replaceAsync(url)` + `play()`; `getPositionMs` → `Math.round(currentTime * 1000)`.

## Docs / deps

- Context7 `/websites/expo_dev`: `useVideoPlayer` / `VideoView` / `replaceAsync` / `currentTime` / `playingChange`.
- Context7 `/tanstack/query`: `QueryClient` + `QueryClientProvider` + `useQuery`.
- Installed with `npx expo install expo-video` (SDK 57) and `npm install @tanstack/react-query`.

## TDD evidence

Skill: `C:\Users\nik\.cursor\skills\test-driven-development\SKILL.md`  
Screens treated as UI/config exception per brief. Adapter cycle:

**RED** (missing module): `ok: true`, `status: fail`, `expect: red`  
**GREEN**: `ok: true`, `status: pass`, `expect: green`

```text
node .../tdd-run.mjs --cwd apps/mobile --file src/player/ExpoVideoPlayer.test.ts --expect red|green --cmd "npm test -- src/player/ExpoVideoPlayer.test.ts"
```

**Full suite:** 5 files, **12** tests passed.  
**Typecheck:** `npx tsc --noEmit` clean.

## Concerns

1. **Navigation vs AGENTS.md:** Brief preferred minimal screen state over Expo Router; followed brief.
2. **Dev client:** `expo-video` needs a development build / Expo Go with matching native module — not validated on device in this task.
3. **Shows:** Checklist mentioned shows; binding only requires `listMovies` — no TV-shows UI yet.

## Commit

`2ffd768` — `feat(mobile): pair/browse/player screens with expo-video`

---

## Follow-up fix: LAN stream bearer headers

**Date:** 2026-10-05  
**Finding:** Task 5 review Important #1 — with `lan_enabled`, `/stream/{id}` requires bearer; `createExpoVideoPlayer` previously called `replaceAsync(url)` with no headers → native play 401s.  
**Status:** DONE  
**Brief:** `.superpowers/sdd/task-5-stream-auth-brief.md`

### Changes

| Path | Action |
|------|--------|
| `apps/mobile/src/player/ExpoVideoPlayer.ts` | `opts.authToken` → `VideoSource` `{ uri, headers: { Authorization: Bearer … } }` when token set; bare URL otherwise |
| `apps/mobile/src/player/ExpoVideoPlayer.test.ts` | Assert headers when `authToken` set; bare-URL case unchanged |
| `apps/mobile/src/screens/PlayerScreen.tsx` | Pass `pairing.token` into adapter; `useMemo` deps include token |

### TDD

Skill: `C:\Users\nik\.cursor\skills\test-driven-development\SKILL.md`  
Runner: skill `tdd-run.mjs` (local copy under `.superpowers/sdd` for this run — Windows `isMainModule` path mismatch on the skills install path skips `main()`; same script body + `--cmd`).

**RED:** `ok: true`, `status: fail`, `expect: red` — assertion expected `{ uri, headers.Authorization: Bearer pair-token }`, got bare URL string.  
**GREEN:** `ok: true`, `status: pass`, `expect: green`

```text
node .../tdd-run.mjs --cwd apps/mobile --file src/player/ExpoVideoPlayer.test.ts --expect red|green --cmd "npm test -- src/player/ExpoVideoPlayer.test.ts"
```

**Full suite:** 5 files, **13** tests passed.  
**Typecheck:** `npx tsc --noEmit` clean.

### Docs

Context7 `/expo/expo`: `VideoSource` / `VideoSourceObject.headers` supported for authenticated requests on Android/iOS.

### Concerns

1. Device/Expo Go LAN playback with bearer not re-validated on hardware in this fix.
2. Skill `tdd-run.mjs` under `~\.cursor\skills\...` does not execute `main()` on this Windows Node setup (path equality); workaround: run a same-content copy or invoke via `--cmd` after fixing the guard.
