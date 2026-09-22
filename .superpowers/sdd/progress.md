# SDD Progress Ledger — Plix TV

**Date:** 2026-09-19

**Session start:** fetch OK; on `dev` (normal checkout, not linked worktree); `origin/dev` and `origin/main` identical at `a344275`; no merge needed. Baseline: **PRE-WORKSPACE EMPTY — expected; Task 0 will establish baseline** (no root `package.json` / `Cargo.toml`).

**Branch:** `feat/slice-1-windows-desktop` (created from `dev` @ `a344275`, 2026-09-19)

**Wave 0:** session-start complete; Context7 pin pending (disjoint: git/ledger vs docs file)

---

## Tasks

- Task 0: implementer **DONE_WITH_CONCERNS** (report `.superpowers/sdd/task-0-report.md`; agent `db7b583a-e420-454a-9f1e-c62c04b71787`).
  - Controller concerns accepted as notes (not re-litigated): zero-byte gitignored sidecar stub OK for Task 0; React 19.3 ≥ 19.2 OK; `workspace.exclude` of src-tauri OK if both cargo surfaces pass; no commit expected.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-0.log`. Nested explore: `6aa9d183-8ca7-4a82-aeca-08183f3fa002`.
  - Review package: `.superpowers/sdd/review-package-task-0.diff` (BASE `a344275` vs WT; uncommitted).
  - **Task 0 review pending.**
- Task 0: **complete** (no commit, review clean, gate PASSED).
- Task 1: **complete** — movie filename parse (2 TDD cycles RED→GREEN). Report: `.superpowers/sdd/task-1-report.md`.
  - Nested explore (verify-gate): `361f3eaf-6cae-4165-b49d-c2a073c1d6a9`.
  - Committed SHA: `b311c4c94a31209029c3e17f5aced140e1c14810` (restores sources after Task 0 scaffold dropped `a7be92d` tree paths). Prior: `a7be92d`. Not pushed.
  - Verify-gate: **GATE PASSED**. Log: `.superpowers/sdd/verify-gate-task-1.log`.
  - Review package: `.superpowers/sdd/review-package-task-1.diff` (BASE `b311c4c^` / `345e245`).
  - **Task 1 review clean.**
- Task 2: **complete** — SxxExx episode filename parse (2 TDD cycles RED→GREEN). Report: `.superpowers/sdd/task-2-report.md`.
  - Nested explore (implement): `de8f2c95-bf0a-413c-b8ef-4560aab2d0bb`.
  - Nested explore (verify-gate): `e908d57b-d0da-490a-842d-b583514ab228`.
  - Committed SHA: `bcf82b6c380a9e0788d7434a056ab5c2c011dbbc`. Not pushed.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-2.log`.
  - Review package: `.superpowers/sdd/review-package-task-2.diff` (BASE `b311c4c`..`bcf82b6`).
  - **Task 2 review pending.**
- Task 2 fix: **complete** — Important review #1 (SxxExx scan `continue` on invalid u16). Report: `.superpowers/sdd/task-2-fix-report.md`.
  - Nested explore (implement): `ea3278a4-bb01-4dfd-91dd-0328ccbe8bed`.
  - Nested explore (verify-gate): `a3705810-861a-4b1d-af6b-56837bb629c6`.
  - Committed SHA: `95e438f93fc0eeb269b13a7826975fe337336830`. Not pushed.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-2-fix.log`. Tauri dev skipped (desktop/src-tauri unchanged vs `bcf82b6`).
  - Review package: `.superpowers/sdd/review-package-task-2-fix.diff` (BASE `bcf82b6`..`95e438f`).
  - **Task 2 fix review pending.**
- Task 2 fix: **review Approved** (2026-09-19).
- Task 3: **complete** — ffprobe JSON stream mapping + `FakeProbe` (2 TDD cycles RED→GREEN). Report: `.superpowers/sdd/task-3-report.md`.
  - Nested explore (implement): `d1e64063-af68-4f67-8cc5-d848a4dc2695`.
  - Nested explore (verify-gate): `2c7fdb6d-1cfe-420d-a7ee-c320f8406536`.
  - Committed SHA: `392b7bae9715fc0260db6e7038fb62f59ed267d4`. Not pushed.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-3.log`. Tauri dev skipped (desktop/src-tauri unchanged vs `95e438f`).
  - Review package: `.superpowers/sdd/review-package-task-3.diff` (BASE `95e438f`..`392b7ba`; media-core + lock only).
  - **Task 3 review Approved** (2026-09-19).
- Task 4: **complete** — SQLite libraries repo (`insert_library` / `list_libraries`, `001_init.sql`). Report: `.superpowers/sdd/task-4-report.md`.
  - Nested explore (implement): `7377dbc1-88ea-43a9-b9b3-829fcc17c0cc`.
  - Nested docs-researcher (sqlx): `2c4c98c1-8e22-4dd0-853e-d4a88982727f`.
  - Committed SHA: `f1bd7542b572c3238c02cdf9b804fc0d30ca8b46`. Not pushed.
  - Nested explore (verify-gate): `bda06525-eca7-4502-80b6-d14761143975`.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-4.log`. Tauri dev skipped (desktop/src-tauri unchanged vs `392b7ba`).
  - Review package: `.superpowers/sdd/review-package-task-4.diff` (BASE `392b7ba`..`f1bd754`; media-db + lock only).
  - **Task 4 review Approved** (2026-09-19).
- Task 5: **complete** — catalog + playback progress repos (3 TDD cycles RED→GREEN). Report: `.superpowers/sdd/task-5-report.md`.
  - Nested explore (implement): `e4cd3951-3983-4c09-938f-89df8491d7da`.
  - Committed SHA: `4460effaef844aa64b664d2e96fa519e1bd0b2df`. Not pushed.
  - Nested explore (verify-gate): `57638b1e-1cf7-4791-9efe-dfd7a1f7e578`.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-5.log`. Tauri dev skipped (desktop/src-tauri unchanged vs `f1bd754`).
  - Review package: `.superpowers/sdd/review-package-task-5.diff` (BASE `f1bd754`..`4460eff`; media-db only).
  - **Task 5 review pending.**
- Task 5 fix: **complete** — Important review #1 (`upsert_show_tree` SQLite transaction). Report: `.superpowers/sdd/task-5-fix-report.md`.
  - Nested explore (implement): `9b3b37e3-be0d-48da-8aea-d511d1f90973`.
  - Committed SHA: `964b46e9c6434ed6ad232e888ca15eba7223ea3a`. Not pushed.
  - TDD: RED (orphan show after FK fail) → GREEN (`cargo test -p media-db` 5/5).
  - Nested explore (verify-gate): `8e2937a9-517d-45e8-8d88-c62612bf1336`.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-5-fix.log`. Tauri dev skipped (desktop/src-tauri unchanged vs `4460eff`).
  - Review package: `.superpowers/sdd/review-package-task-5-fix.diff` (BASE `4460eff`..`964b46e`; media-db only).
  - **Task 5 fix review Approved** (2026-09-19).
- Task 6: **complete** — `scan_library` movie + TV (2 TDD cycles RED→GREEN). Report: `.superpowers/sdd/task-6-report.md`.
  - Nested explore (implement): `92781566-27b0-45e4-b69f-95eda8c9fd7e`.
  - Nested docs-researcher (sqlx/async traits after cargo add): `45e2759e-765e-4c6d-887a-a362c51aa203`.
  - Committed SHA: `107cf4804bc2d09e4580112a16ec3160505fa4e1` — `feat(media-core): scan movie and TV libraries with TDD`. Not pushed.
  - Implementer: **DONE_WITH_CONCERNS** — `Catalog` + `ScanLibrary` seam vs plan `scan_library(pool: &SqlitePool, …)` signature (documented in `scan.rs`).
  - Nested explore (verify-gate): `a5ac6468-d667-4906-b42e-e17dd74cdefe`.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-6.log`. Tauri dev skipped (desktop unchanged vs `964b46e`).
  - Review package: `.superpowers/sdd/review-package-task-6.diff` (BASE `964b46e`..`107cf480`; media-core + lock only).
  - **Task 6 review Approved** (2026-09-19). Important follow-up (do not block Task 7): nothing writes `media_files` yet — needed before Play; Task 8 may insert manually.
- Task 7: **complete** — Axum health + libraries + movies catalog (3 TDD cycles RED→GREEN). Report: `.superpowers/sdd/task-7-report.md`.
  - Nested explore (implement): `cf66fbc4-b2e2-4ad9-bf37-6799f55204c3`.
  - Nested docs-researcher (axum 0.8.9): `fbb9a349-af02-4c3e-a85d-622550e7406f`.
  - Committed SHA: `b71c14d07932520a50f4fcf70c2f6836e10b96bf` — `feat(media-server): Axum health, libraries, and movies catalog with TDD`. Not pushed.
  - `media_db::list_movies` added for `GET /api/movies`. No `media_files` writer. No stream/playback.
  - Nested explore (verify-gate): `ec1d5662-9fb9-4911-bc05-ee6534114b29`.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-7.log`. Tauri dev skipped (desktop unchanged vs `107cf48`).
  - Review package: `.superpowers/sdd/review-package-task-7.diff` (BASE `107cf48`..HEAD; media-server + media-db + lock).
  - **Task 7 review Approved** (2026-09-19).
- Task 8: **complete** — Range `GET /stream/:id` (1 TDD cycle RED→GREEN). Report: `.superpowers/sdd/task-8-report.md`.
  - Nested explore (implement): `5f9f6d78-35df-4ce9-884e-6ef049127ed9`.
  - Committed SHA: `375ecd8de7d96d4500bc47eaf18bcb1d700b5005` — `feat(media-server): serve Range GET /stream/:id with TDD`. Not pushed.
  - Manual `media_files` insert in test; no scan→`media_files` writer. No playback session.
  - Nested explore (verify-gate): `1912670b-f818-451e-b54b-35c95fd7e57b`.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-8.log`. Tauri dev skipped (desktop unchanged vs `0992889`).
  - Review package: `.superpowers/sdd/review-package-task-8.diff` (BASE `0992889`..`375ecd8`; media-server only).
  - **Task 8 review Approved** (2026-09-19).
  - Note for Task 11: Task 8 Range stream loads the selected byte range into RAM (`Vec<u8>`) — replace with streaming/mmap before desktop play if needed.
- Task 9: **complete** — playback session DirectPlay | Unavailable + `POST /api/playback/session` (3 TDD cycles RED→GREEN). Report: `.superpowers/sdd/task-9-report.md`.
  - Nested explore (implement): `3e1b56d1-b721-4392-9b3b-3ec04688fe09`.
  - Committed SHA: `cb13c9253f87ff9828ece92baa0989210be439b3` — `feat: decide direct play and return stream URL with TDD`. Not pushed.
  - No desktop UI. Stream URL `/stream/{id}`; oneshot tests (no bind).
  - Nested explore (verify-gate): `0247775c-20db-4f21-8941-2f703083ca13`.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-9.log`. Tauri dev skipped (desktop unchanged vs `375ecd8`).
  - Review package: `.superpowers/sdd/review-package-task-9.diff` (BASE `375ecd8`..`cb13c92`; media-core + media-server + SDD).
  - **Task 9 review Approved** (2026-09-19).
- Task 10: **complete** — typed desktop media-server API client (4 TDD cycles RED→GREEN). Report: `.superpowers/sdd/task-10-report.md`.
  - Nested explore (implement): `a86e5b15-f17c-4cb7-a1ff-457c803bd553`.
  - Committed SHA: `b1d57d8e49bd4bddbedd34481127c52e8c502120` — `feat(desktop): add typed media-server API client with TDD`. Not pushed.
  - `createClient` → list/create libraries, list movies, create playback session; Vitest mocks global `fetch` only. No browse UI / FakePlayer.
  - Nested explore (verify-gate): `0c5044c5-2728-42eb-83ff-305d16af1714`.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-10.log`. Tauri dev skipped (src-tauri unchanged vs `24e76d66`).
  - Review package: `.superpowers/sdd/review-package-task-10.diff` (BASE `24e76d66`..`b1d57d8`; apps/desktop API client only).
  - **Task 10 review Approved** (2026-09-19).
- Task 11: **complete** — desktop browse + play UI (3 TDD cycles RED→GREEN). Report: `.superpowers/sdd/task-11-report.md`.
  - Nested explore (implement): `28bc614e-267a-43c2-8b15-da43995ced31`.
  - Nested docs-researcher (React): `a780ee9f-ebe0-4961-9242-5d2612a80903`.
  - Committed SHA: `5910864692f1e1a5a3d08bdee32566ef9308ad29` — `feat(desktop): browse libraries and start playback from the API client`. Not pushed.
  - Query lists + Zustand player chrome; `onPlay` with absolute stream URL. No FakePlayer/mpv/sidecar.
  - `npm test` 8/8; `tsc -b` pass.
  - Nested explore (verify-gate): `3f4b8d21-3bd3-4285-885b-52c13d912b1f`.
  - Verify-gate: **GATE PASSED** (2026-09-19). Log: `.superpowers/sdd/verify-gate-task-11.log`. Tauri dev skipped (src-tauri unchanged vs `b1d57d8`).
  - Review package: `.superpowers/sdd/review-package-task-11.diff` (BASE `b1d57d8`..`5910864`; apps/desktop UI only).
  - **Task 11 review Approved** (2026-09-19). Review: `.superpowers/sdd/task-11-review.md`. Nested explore (review): `33f5e246-8c30-436c-8ddd-ada2e05f8fe0`. Important: 0. No Task 12 leakage.
- Task 12: **complete** — OpenAPI Slice 1 routes + mobile/android-tv README stubs (1 TDD cycle RED→GREEN). Report: `.superpowers/sdd/task-12-report.md`.
  - Nested explore: `5a806a93-1229-4271-a876-d29920bda955`.
  - Nested docs-researcher: `69705614-0a2f-467a-98ae-2da282d833ba`.
  - `packages/api-spec` contract test 1/1; desktop vitest 8/8 unchanged.
  - Committed SHA: `76d54bcb55e141fac3471ef52463ed34095bf6a1` — `docs(api-spec): publish Slice 1 OpenAPI and future client stubs`. Not pushed.
  - Verify-gate HEAD: `51d2ef80afe074b38f821c8bc11c16f7b6224301` (amended tip vs report `76d54bc`).
  - Nested explore (verify-gate): `5b8bfc3d-233f-428b-9886-12510449e562`.
  - Verify-gate: **GATE PASSED** (2026-09-20). Log: `.superpowers/sdd/verify-gate-task-12.log`. Tauri dev skipped (src-tauri unchanged vs `5910864`).
  - Review package: `.superpowers/sdd/review-package-task-12.diff` (BASE `5910864`..`51d2ef8`; api-spec + README stubs + SDD).
  - **Task 12 review Approved** (2026-09-20). Review: `.superpowers/sdd/task-12-review.md`. Nested explore (review): `411fb56c-dda7-4888-bd63-d59fb4be2720`. Important: 0. FakePlayer/sidecar **out of Task 12 spec** (ledger only).

---

## Git policy (2026-09-19)

**User:** commit each finished Slice 1 task; agent does not push.

| Task | SHA | Subject |
|------|-----|---------|
| Task 0 workspace | `8d13370` | feat(desktop): scaffold Tauri 2 workspace for Slice 1 |
| Tauri MCP wiring | `345e245` | chore: add project tauri-mcp stdio config |
| Task 1 filename TDD (early) | `a7be92d` | parse movie file names via TDD (dots + folder-style year) |
| Task 1 filename TDD (tip) | `b311c4c` | feat(media-core): parse movie file names with TDD |
| Task 2 episode TDD | `bcf82b6` | feat(media-core): parse SxxExx episode names with TDD |
| Task 2 review fix | `95e438f` | fix(media-core): keep scanning after invalid SxxExx captures |
| Task 3 probe TDD | `392b7ba` | feat(media-core): map ffprobe JSON streams with TDD |
| Task 4 libraries SQLite | `f1bd754` | feat(media-db): insert and list libraries on SQLite with TDD |
| Task 5 catalog+progress | `4460eff` | feat(media-db): upsert catalog and playback progress with TDD |
| Task 5 review fix | `964b46e` | fix(media-db): run show-tree upsert in one SQLite transaction |
| Task 6 scan_library | `107cf48` | feat(media-core): scan movie and TV libraries with TDD |
| Task 7 Axum catalog | `b71c14d` | feat(media-server): Axum health, libraries, and movies catalog with TDD |
| Task 8 Range stream | `375ecd8` | feat(media-server): serve Range GET /stream/:id with TDD |
| Task 9 playback session | `cb13c92` | feat: decide direct play and return stream URL with TDD |
| Task 10 desktop API client | `b1d57d8` | feat(desktop): add typed media-server API client with TDD |
| Task 11 browse + play UI | `5910864` | feat(desktop): browse libraries and start playback from the API client |
| Task 12 OpenAPI + stubs | `51d2ef8` (`76d54bc` amended) | docs(api-spec): publish Slice 1 OpenAPI and future client stubs |

---

## Slice 1 whole-branch closeout (2026-09-20)

**Reviewer:** SDD final spec+quality (read-only; review markdown only).  
**HEAD:** `51d2ef80afe074b38f821c8bc11c16f7b6224301` on `feat/slice-1-windows-desktop`.  
**Merge-base `dev`:** `a3442757f1626a1b1336cc15936170fb61f386c6`.  
**Review:** `.superpowers/sdd/slice-1-final-review.md`.  
**Nested explore:** tree [`f35118a4-aae9-4949-a7cf-88a1e3d4ab1b`](f35118a4-aae9-4949-a7cf-88a1e3d4ab1b); API/stream [`44fff0cf-f5ad-4d96-95ff-c00969cb18be`](44fff0cf-f5ad-4d96-95ff-c00969cb18be).

**Verdict: Changes requested** (Important findings block Approved). Tasks 0–12 per-task reviews remain Approved; slice as shipped is not.

**Important (5):**
1. FakePlayer / MpvPlayer / sidecar lifecycle missing (`sidecar.rs` / `player.rs`)
2. `media-server` binary does not bind `127.0.0.1:32400` (empty `main`)
3. Scan never writes `media_files`; Play uses catalog `movie.id` as stream id
4. `GET /stream/:id` RAM-buffers the response body
5. No scan HTTP route or desktop Scan action

**Shippable without FakePlayer/sidecar?** No.

**Next:** Slice 1 fixes above — do **not** start Slices 2–7. No commit/push from this closeout.

---

## Slice 1 Important fixes (2026-09-20)

**Status:** DONE (product commit on branch; not pushed).  
**Report:** `.superpowers/sdd/slice-1-important-fix-report.md`.  
**Nested:** explore ids above; Context7 Tauri 2.11 sidecar (implementer session).

All five Important findings addressed: loopback `media-server` bind, scan→`media_files` (id = catalog id), ranged stream without full-body buffer, `POST /api/libraries/{id}/scan` + desktop Scan, `FakePlayer` + sidecar spawn + `player_load` wire.

- **Commit:** `454cda75c481020dcfc6ae2217b66004b5b91f5d` — `fix(slice-1): complete loopback play path with scan, stream, and sidecar`. Not pushed.
- **Verify-gate (Important-fix):** **GATE PASSED** (2026-09-20). Log: `.superpowers/sdd/verify-gate-slice-1-important-fix.log`. Nested explore: `d667c75d-ccef-49aa-826f-4276c57bc457`.
- **Tests:** workspace Rust 26/26; src-tauri 2/2; desktop vitest 9/9; api-spec 1/1. Tauri dev smoke: UI + `127.0.0.1:32400/health` 200 after local release `media-server` copy (0-byte repo stub fails bind os 193).
- **Review package:** `.superpowers/sdd/review-package-slice-1-important-fix.diff` (BASE `51d2ef8`..`454cda7`).

---

## Slice 1 Important-fix re-review (2026-09-20)

**Reviewer:** read-only re-review (review markdown only; no product edits; no commit/push).  
**HEAD:** `454cda75c481020dcfc6ae2217b66004b5b91f5d` on `feat/slice-1-windows-desktop`.  
**BASE:** `51d2ef80afe074b38f821c8bc11c16f7b6224301`.  
**Review:** `.superpowers/sdd/slice-1-important-fix-review.md`.  
**Nested explore (new leaf):** [`15dd5fba-c19c-4905-856c-00f6b8647713`](15dd5fba-c19c-4905-856c-00f6b8647713).

**Verdict: Approved.** Original Important 1–5 **closed**. Remaining Important: **0**.

**Shippable for Windows desktop loopback play?** **Yes** (local gitignored sidecar copy; FakePlayer load, not mpv window).

**Not started:** Slices 2–7.
