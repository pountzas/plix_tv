# Task 5 Review — Device events + Compose TV UI (Slice 4)

**Reviewer:** task-scoped SDD review (read-only)  
**Date:** 2026-10-05  
**Brief:** `.superpowers/sdd/task-5-brief.md`  
**Report:** `.superpowers/sdd/task-5-report.md` (includes AGP + Compose fix appendix)  
**Diff:** `.superpowers/sdd/review-package-task-5.diff`  
**Range:** `e3f9169` → `6b807c3` (4 commits: stubs → AGP/Compose fix → docs)

## Verdict

**APPROVED** — brief acceptance criteria met at HEAD; verification gate passed.

Initial commit `51ae282` left Compose as JVM documentation stubs (report: `DONE_WITH_CONCERNS`). Follow-up `5466c1a` converts `:android-tv` to an AGP library with real `@Composable` screens; that fix is in scope for this review package and closes the gap.

## Verification gate

| Check | Result |
|-------|--------|
| `verify-gate-task-5.log` | **GATE PASSED** |
| `./gradlew :android-tv:test` | BUILD SUCCESSFUL |
| `apps/desktop` npm test | 12 passed |

Gate run at HEAD `6b807c3` with `ANDROID_HOME` set.

## Acceptance criteria (brief)

| Criterion | Status | Evidence |
|-----------|--------|----------|
| `parseDeviceEvent`: `Play` + url `/stream/x` → `DeviceEvent.Play` | Pass | `DeviceEventParserTest.playParsesUrlStreamX`; parser maps camelCase fields |
| Unknown event type → `null` | Pass | `DeviceEventParserTest.unknownTypeReturnsNull`; `else -> null` in parser |
| No WebSocket until Slice 5 | Pass | No WebSocket references under `apps/android-tv`; diff adds parser/UI only |
| Compose TV home rows + player | Pass | `HomeScreen`: `LazyColumn` / `LazyRow`, `StandardCardContainer`; `PlayerScreen`: Media3 `PlayerSurface` |
| Pairing `deviceKind = "tv"` unchanged | Pass | `PairingRepository.kt` not in diff; still `deviceKind = "tv"` |

## Out of scope (must not appear)

| Item | Status |
|------|--------|
| Phone UI (Slice 3) | Pass — no `apps/mobile` changes in diff |
| WebSocket server (Slice 5) | Pass |
| FFmpeg (Slice 6) | Pass |
| TMDB (Slice 7) | Pass |

## Spec alignment

- Sealed `DeviceEvent` matches plan (`Play`, `Pause`, `Resume`, `Seek`, `Stop`) and brief API shape.
- Parser is a pure seam: no callers yet; appropriate for Slice 5 hub wiring.
- `Play` requires `sessionId` and `url`; missing fields → `null` (strict, acceptable for wire safety).
- `startPositionMs` defaults to `0L` when absent — reasonable for optional field.

## Quality notes

### Strengths

- TDD evidence for parser (RED → GREEN) documented in report.
- AGP migration is minimal: library module, empty manifest, Compose BOM + `tv-material`, Media3 1.9.4 for `media3-ui-compose`.
- Existing Tasks 1–4 unit tests still run under `:android-tv:test` (gate + report: 10 tests × debug/release variants).

### Non-blocking (Slice 5+)

1. **TV focus / D-pad:** `HomeScreen` uses `Modifier.clickable`; TV apps usually prefer focusable TV Material patterns. Acceptable stub for browse row; polish when wiring navigation.
2. **Parser coverage:** Only `Play` + unknown tested (brief minimum). `Pause`/`Resume`/`Seek`/`Stop` branches untested — fine until Slice 5 adds wire examples.
3. **No app module:** Library-only; no Activity/Fragment hosting composables — expected; report calls this out.
4. **`Media3Player`:** Still unimplemented throws (Task 4 seam); `PlayerScreen` accepts any `Player` — ExoPlayer integration remains follow-up, not Task 5.
5. **CI/host:** Builds now require Android SDK (`local.properties` / `ANDROID_HOME`); document for agents without SDK (report already notes).

### Blockers

None.

## Commit narrative (review package)

1. `51ae282` — parser, tests, JVM “seam” UI (pre-fix).
2. `19ee622` — task report.
3. `5466c1a` — AGP library + real Compose TV UI (**closes brief UI requirement**).
4. `6b807c3` — report appendix + gate evidence.

## Sign-off

Task 5 Slice 4 deliverables are **complete and gate-clean** at `6b807c3`. Proceed to Slice 5 (WebSocket/hub + wire `parseDeviceEvent` to playback) without rework on this slice.
