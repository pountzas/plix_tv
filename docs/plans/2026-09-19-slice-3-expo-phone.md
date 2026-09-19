---
name: Plix TV Slice 3 Phone
overview: "Slice 3 of 7 — agent-ready TDD plan. Expo Android phone pairs (Slice 2), browses Slice 1 catalog, plays /stream locally. Cast button disabled until Slice 5. Parallel with Slice 4."
todos:
  - id: s3-client
    content: "Tasks 1–2: Expo app + TDD PlixClient pairing and listMovies (reuse DTO names from Slice 1)"
    status: pending
  - id: s3-player
    content: "Tasks 3–4: FakePlayer + session URL; resume PUT; wire Android video from current Expo docs"
    status: pending
  - id: s3-ui
    content: "Task 5: Pair/browse/detail/player screens; Play on TV disabled"
    status: pending
isProject: false
---

# Plix TV Slice 3 Implementation Plan (Expo Android phone)

> **For agentic workers:** TDD + Context7 `/websites/expo_dev` for the **installed** Expo SDK before any player/navigation import. After [Slice 2](2026-09-19-slice-2-lan-pairing.md). Parallel with [Slice 4](2026-09-19-slice-4-android-tv.md).

**Goal:** Android phone pairs, browses movies/TV, plays locally via Range stream, saves progress.

**Architecture:** `apps/mobile` is an HTTP client of Slice 1 APIs + Slice 2 pairing. No direct TV connection ([Slice 5](2026-09-19-slice-5-cast-to-tv.md)).

**Tech stack:** Expo Android, React Native, TanStack Query, Jest or Vitest as Expo template provides, SecureStore per current docs.

## Sibling plans

- [Slice 1](2026-09-19-slice-1-windows-desktop.md) — `MovieDto`, `/stream/:id`, session
- [Slice 2](2026-09-19-slice-2-lan-pairing.md) — prerequisite
- **Slice 3 (this file)**
- [Slice 4](2026-09-19-slice-4-android-tv.md) — parallel
- [Slice 5](2026-09-19-slice-5-cast-to-tv.md) — enables Play on TV
- [Slice 6](2026-09-19-slice-6-transcode.md) — capabilities + HLS later
- [Slice 7](2026-09-19-slice-7-metadata-clients.md) — iOS + mDNS + posters
- [CI/CD](2026-09-19-slice-ci-cd.md) — EAS APK **or** OTA via TuRuToDo `decide-release` (no version bump on JS-only)

## Global constraints

- Reuse `LibraryDto`, `MovieDto`, `PlaybackSessionRequest` field names from Slice 1 `apps/desktop/src/api/types.ts` — copy to `apps/mobile/src/api/types.ts`, do not fork names.
- TDD client and player adapter first. Config exception: `app.json` / Expo plugins.
- Android only. No iOS bundle id work.
- Named types, no `React.FC`, exhaustive `switch` on `PlaybackSessionResponse.mode`.
- `mode: "transcode"` must be a `never`-exhaustiveness partner: handle as “unsupported on this slice” UI, not a crash (Slice 6 will use it).

---

## Locked files

- Create: `apps/mobile/package.json` (Expo)
- Create: `apps/mobile/src/api/types.ts`
- Create: `apps/mobile/src/api/client.ts`
- Create: `apps/mobile/src/api/client.test.ts`
- Create: `apps/mobile/src/pairing/pairingStore.ts`
- Create: `apps/mobile/src/pairing/pairingStore.test.ts`
- Create: `apps/mobile/src/player/MediaPlayer.ts`
- Create: `apps/mobile/src/player/FakePlayer.ts`
- Create: `apps/mobile/src/player/FakePlayer.test.ts`
- Create: `apps/mobile/src/player/createPlayback.ts`
- Create: `apps/mobile/src/player/createPlayback.test.ts`
- Create: `apps/mobile/src/screens/PairScreen.tsx`
- Create: `apps/mobile/src/screens/LibraryScreen.tsx`
- Create: `apps/mobile/src/screens/PlayerScreen.tsx`

Share OpenAPI from `packages/api-spec/openapi.yaml`.

---

### Task 1: `completePairing` client

**Interfaces:**

```ts
export type DeviceKindDto = "phone" | "tv" | "desktop";
export type PairingCompleteResponse = { deviceId: string; token: string };
export type PlixClient = {
  completePairing: (input: { pin: string; deviceName: string; deviceKind: DeviceKindDto }) => Promise<PairingCompleteResponse>;
  listMovies: () => Promise<MovieDto[]>;
  createPlaybackSession: (input: PlaybackSessionRequest) => Promise<PlaybackSessionResponse>;
  putProgress: (mediaId: string, positionMs: number) => Promise<void>;
  getProgress: (mediaId: string) => Promise<number | null>;
};
```

- [ ] **Step 1:**

```ts
test("completePairing stores token from JSON", async () => {
  const fetchImpl = async () =>
    new Response(JSON.stringify({ deviceId: "dev1", token: "tok_abc" }), { status: 200 });
  const client = createClient({ baseUrl: "http://192.168.1.5:32400", fetchImpl, token: null });
  const result = await client.completePairing({
    pin: "123456",
    deviceName: "Pixel",
    deviceKind: "phone",
  });
  expect(result.token).toBe("tok_abc");
});
```

- [ ] **Step 2:** `tdd-run --cwd apps/mobile --file src/api/client.test.ts --expect red`
- [ ] **Step 3:** POST `/api/pairing/complete`.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** New test `listMovies sends Authorization Bearer tok_abc`.

---

### Task 2: Pairing store

**Files:** `pairingStore.ts` + test

```ts
export type PairingState = { baseUrl: string; token: string; deviceId: string } | null;
export async function savePairing(state: PairingState): Promise<void>
export async function loadPairing(): Promise<PairingState>
```

- [ ] Test: save `{ baseUrl: "http://10.0.0.8:32400", token: "t", deviceId: "d" }` then load equals that object. Fake storage map, not SecureStore in unit test (inject `KeyValueStore` seam).
- [ ] Red/green. Production adapter wraps SecureStore after Context7.

---

### Task 3: Session → player URL

```ts
export async function startLocalPlayback(
  client: PlixClient,
  player: MediaPlayer,
  mediaId: string,
  mediaKind: "movie" | "episode",
): Promise<void>
```

- [ ] **Step 1:** Fake client returns `{ mode: "direct_play", url: "/stream/abc", reason: null }`; `FakePlayer.lastUrl === "http://10.0.0.8:32400/stream/abc"` (prefix baseUrl if url starts with `/`).
- [ ] Red/green `createPlayback.test.ts`.
- [ ] New cycle: `mode: "unavailable"` does not call `load`, throws `PlaybackUnavailableError` with reason `file_not_found`.

---

### Task 4: Progress

- [ ] Test: `onPause` calls `putProgress("abc", 1500)` with literal `1500`.
- [ ] Inject `player.getPositionMs()`.

---

### Task 5: Screens + native player

- [ ] PairScreen: URL + PIN, `deviceKind: "phone"`.
- [ ] LibraryScreen: movies/shows via Query.
- [ ] PlayerScreen: native video from **current Expo docs** (do not assume `expo-av`). Adapter implements `MediaPlayer`.
- [ ] Button label `Play on TV` `disabled`; comment points to Slice 5.

## Out of scope

iOS (7), cast protocol (5), HLS (6), TV UI (4).
