---
name: Plix TV Slice 4 TV
overview: "Slice 4 of 7 — agent-ready TDD plan. Kotlin Android TV + Compose + Media3 direct play. Pairs via Slice 2. Event socket stub for Slice 5. Parallel with Slice 3."
todos:
  - id: s4-repos
    content: "Tasks 1–2: TDD pairing + catalog repositories with fake HTTP (same DTO field names as Slice 1)"
    status: pending
  - id: s4-session
    content: "Task 3: TDD session mapping direct_play vs unavailable; transcode branch reserved"
    status: pending
  - id: s4-player
    content: "Task 4: MediaPlayer interface + fake; Media3 adapter after current docs"
    status: pending
  - id: s4-ui-events
    content: "Task 5: Compose TV browse/play; deviceKind tv; stub device events consumer"
    status: pending
isProject: false
---

# Plix TV Slice 4 Implementation Plan (Kotlin Android TV)

> **For agentic workers:** JUnit TDD on JVM first. Context7/Android docs for Media3 **version in Gradle**. After [Slice 2](2026-09-19-slice-2-lan-pairing.md). Parallel with [Slice 3](2026-09-19-slice-3-expo-phone.md).

**Goal:** Android TV pairs, browses with D-pad, direct-plays `/stream/:id`.

**Architecture:** Native client. Renderer for [Slice 5](2026-09-19-slice-5-cast-to-tv.md). HLS in [Slice 6](2026-09-19-slice-6-transcode.md).

**Tech stack:** Kotlin, Compose for TV, Media3, OkHttp, kotlinx.serialization matching OpenAPI names.

## Sibling plans

- [Slice 1](2026-09-19-slice-1-windows-desktop.md) — catalog/stream
- [Slice 2](2026-09-19-slice-2-lan-pairing.md) — prerequisite
- [Slice 3](2026-09-19-slice-3-expo-phone.md) — parallel
- **Slice 4 (this file)**
- [Slice 5](2026-09-19-slice-5-cast-to-tv.md) — command bus
- [Slice 6](2026-09-19-slice-6-transcode.md) — HLS
- [Slice 7](2026-09-19-slice-7-metadata-clients.md) — posters/mDNS
- [CI/CD](2026-09-19-slice-ci-cd.md) — Gradle `test` / `assembleRelease` (not EAS)

## Global constraints

- JSON field names identical to Slice 1 (`mediaId`, `mode: "direct_play"`, not `directPlay` in JSON).
- TDD repositories with `FakePlixApi`. Instrumentation smoke optional at end.
- Exhaustive `when` on `PlaybackMode` with `Unavailable` and a `Transcode` stub that shows “needs Slice 6”.
- No Expo. No phone layouts.

---

## Locked files

- Create: `apps/android-tv/build.gradle.kts` (and module)
- Create: `apps/android-tv/src/main/java/tv/plix/api/Dto.kt`
- Create: `apps/android-tv/src/main/java/tv/plix/api/PlixApi.kt`
- Create: `apps/android-tv/src/test/java/tv/plix/api/PlixApiTest.kt`
- Create: `apps/android-tv/src/main/java/tv/plix/pairing/PairingRepository.kt`
- Create: `apps/android-tv/src/test/java/tv/plix/pairing/PairingRepositoryTest.kt`
- Create: `apps/android-tv/src/main/java/tv/plix/playback/PlaybackMode.kt`
- Create: `apps/android-tv/src/main/java/tv/plix/playback/SessionMapper.kt`
- Create: `apps/android-tv/src/test/java/tv/plix/playback/SessionMapperTest.kt`
- Create: `apps/android-tv/src/main/java/tv/plix/player/MediaPlayer.kt`
- Create: `apps/android-tv/src/test/java/tv/plix/player/FakeMediaPlayerTest.kt`
- Create: `apps/android-tv/src/main/java/tv/plix/events/DeviceEvent.kt` — sealed class for Slice 5
- Create: `apps/android-tv/src/main/java/tv/plix/events/DeviceEventParser.kt`
- Create: `apps/android-tv/src/test/java/tv/plix/events/DeviceEventParserTest.kt`
- Create: `apps/android-tv/src/main/java/tv/plix/ui/HomeScreen.kt`
- Create: `apps/android-tv/src/main/java/tv/plix/ui/PlayerScreen.kt`

---

### Task 1: Pairing repository

```kotlin
data class PairingComplete(val deviceId: String, val token: String)
interface PlixApi {
    suspend fun completePairing(pin: String, deviceName: String, deviceKind: String): PairingComplete
}
```

- [ ] **Step 1:** Fake API returns `PairingComplete("dev1", "tok")`; repository `pair("123456")` using `deviceKind = "tv"` saves token in `FakeTokenStore`.
- [ ] **Step 2:** Red `./gradlew :android-tv:test --tests tv.plix.pairing.PairingRepositoryTest`
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Green.

---

### Task 2: Catalog

```kotlin
@Serializable
data class MovieDto(val id: String, val title: String, val year: Int?, val libraryId: String)
```

- [ ] Test: decode JSON `{"id":"m1","title":"Heat","year":1995,"libraryId":"l1"}` → title `Heat` year `1995`.
- [ ] Red/green. Then list endpoint mapping.

---

### Task 3: Session mapper

```kotlin
fun mapSession(jsonMode: String, url: String?, reason: String?): PlaybackDecision
```

- [ ] **Step 1:**

```kotlin
@Test
fun directPlayBuildsAbsoluteUrl() {
    val d = mapSession("direct_play", "/stream/abc", null, baseUrl = "http://10.0.0.8:32400")
    assertEquals(PlaybackDecision.DirectPlay("http://10.0.0.8:32400/stream/abc"), d)
}
```

- [ ] Red/green.
- [ ] New tests: `unavailable` + reason `file_not_found`; `transcode` → `PlaybackDecision.Unsupported("slice6")` until Slice 6.

---

### Task 4: Fake MediaPlayer

```kotlin
interface MediaPlayer {
    fun load(url: String)
    fun pause()
    fun resume()
    fun seekMs(positionMs: Long)
}
```

- [ ] `FakeMediaPlayer.load("http://10.0.0.8:32400/stream/abc")` then `lastUrl` equals that string.
- [ ] Production `Media3Player` after fetching Media3 Compose docs for the Gradle version.

---

### Task 5: Device events stub (Slice 5 seam)

```kotlin
sealed class DeviceEvent {
    data class Play(val sessionId: String, val url: String, val startPositionMs: Long) : DeviceEvent()
    data object Pause : DeviceEvent()
    data object Resume : DeviceEvent()
    data class Seek(val positionMs: Long) : DeviceEvent()
    data object Stop : DeviceEvent()
}

fun parseDeviceEvent(type: String, body: JsonObject): DeviceEvent?
```

- [ ] Test: `type = "Play"` url `/stream/x` → `DeviceEvent.Play`. Unknown type returns `null` (ignore).
- [ ] Do not connect WebSocket until Slice 5; parser is the seam.
- [ ] Compose TV home rows + player. Pairing `deviceKind = "tv"`.

## Out of scope

Phone UI (3), WebSocket server (5), FFmpeg (6), TMDB (7).
