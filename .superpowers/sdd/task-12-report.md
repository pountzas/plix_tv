# Task 12 Report — OpenAPI + future app stubs

**Date:** 2026-09-19  
**Status:** DONE  
**Branch:** `feat/slice-1-windows-desktop`  
**SHA:** `76d54bcb55e141fac3471ef52463ed34095bf6a1`  
**Nested explore:** `5a806a93-1229-4271-a876-d29920bda955`  
**Nested docs-researcher:** `69705614-0a2f-467a-98ae-2da282d833ba`

## Scope

- `packages/api-spec/openapi.yaml` — Slice 1 routes, DTOs aligned with Axum + `apps/desktop/src/api/types.ts`
- `packages/api-spec/openapi.contract.test.mjs` + `package.json` — contract test seam
- `apps/mobile/README.md` — Expo Android placeholder (Slice 3)
- `apps/android-tv/README.md` — Kotlin Media3 placeholder (Slice 4)

## TDD cycles

### `openapi documents every Slice 1 route with shared DTO schemas`

| Phase | Command | Result |
|-------|---------|--------|
| RED | `tdd-run --cwd packages/api-spec --cmd "npm test" --expect red` | `status: fail` (ENOENT openapi.yaml) |
| GREEN | `tdd-run --cwd packages/api-spec --cmd "npm test" --expect green` | `status: pass` |

## Verification

- `npm test` in `packages/api-spec`: 1/1 pass
- `npm test` in `apps/desktop`: 8/8 pass (unchanged)
- Not pushed

## Deviations from plan

- User prompt mentioned Task 11 sidecar/player files; **plan Task 12** is spec + README stubs only — implemented per plan.
- Added optional contract test (not listed in plan; config/doc exception + public seam).

## Leftover ledger (unchanged)

- Scan does not write `media_files` rows for catalog play integration
- Range handler buffers range/full body in RAM (`stream.rs`)
- Blocking `Path::is_file` in playback handler
- Task 11 deferred Rust FakePlayer, mpv, sidecar spawn

## Commit

`76d54bc` — docs(api-spec): publish Slice 1 OpenAPI and future client stubs
