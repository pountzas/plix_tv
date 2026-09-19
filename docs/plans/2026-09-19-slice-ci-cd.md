---
name: Plix TV CI CD
overview: "Slice CI of 8. GitHub Actions + release-please + Tauri updater + EAS, adapted from pountzas/reach-Panel. Independent app versions. PR runs unit + integration via shared scripts. Security: CodeQL, cargo-audit, npm audit, gitleaks, Dependabot. Signed desktop updates. EAS/Gradle APKs."
todos:
  - id: ci-pr-workflows
    content: "Task 1: PR ci.yml path filters + scripts/ci that run unit and integration tests; YAML vitest contracts"
    status: pending
  - id: ci-security
    content: "Task 1b: Security job — CodeQL, cargo audit, npm audit, gitleaks; Dependabot; fail PR on high/critical"
    status: pending
  - id: ci-release-please
    content: "Task 2: release-please independent packages (desktop, mobile, android-tv) + conventional commits"
    status: pending
  - id: ci-desktop-updater
    content: "Task 3: Signed Tauri Windows release + updater/latest.json (copy reach-Panel release.yml, drop Blob until needed)"
    status: pending
  - id: ci-clients
    content: "Task 4–5: EAS Android APK (phone) and Gradle TV APK; Dependabot"
    status: pending
  - id: ci-ota
    content: "Task 6 (after Slice 3): EAS Update workflow — channels, runtimeVersion, JS-only vs native APK rules"
    status: pending
isProject: false
---

# Plix TV CI/CD Implementation Plan

> **For agentic workers:** TDD the workflow YAML with Vitest contract tests (same pattern as [pountzas/reach-Panel](https://github.com/pountzas/reach-Panel)). Context7: `/tauri-apps/tauri-docs` updater, `/websites/expo_dev` EAS. Implement **with Slice 1** for desktop CI; add client jobs when Slices 3–4 exist. Do not invent Vercel/Blob unless we later copy that install-site.

**Goal:** Every PR runs the same scripts a developer runs locally: unit tests, a small integration suite, and security scans. Releases still ship signed desktop updates and client APKs.

**Architecture:** One git repo. GitHub Actions. **release-please** per app. `scripts/ci/` is the single entry point (CI calls it; humans call it). Sidecar `media-server.exe` ships inside the desktop installer, not as its own GitHub Release.

**Tech stack (from reach-Panel, plus scans they do not have):** release-please, rust-cache, Node 22, Tauri updater signing, EAS APK, Dependabot, **GitHub CodeQL**, **cargo-audit**, **npm audit --audit-level=high**, **gitleaks**.

## Sibling plans

- [Slice 1 — Windows server + desktop](plix_tv_windows_v1_71bff3f0.plan.md) — first CI target (`crates/**`, `apps/desktop/**`)
- [Slice 2 — LAN](plix_tv_slice2_lan_pairing.plan.md) — no extra pipeline
- [Slice 3 — Expo phone](plix_tv_slice3_expo_phone.plan.md) — add `ci-mobile.yml` + EAS
- [Slice 4 — Android TV](plix_tv_slice4_android_tv.plan.md) — add `ci-android-tv.yml` Gradle
- [Slice 5 — Phone-to-TV](plix_tv_slice5_cast_to_tv.plan.md) — same clients, no new store
- [Slice 6 — Transcode](plix_tv_slice6_transcode.plan.md) — ffmpeg binaries in desktop artifact
- [Slice 7 — Mac/iOS](plix_tv_slice7_metadata_clients.plan.md) — add `macos-latest` Tauri + EAS iOS
- **CI (this file)**

## What we copy vs change from reach-Panel

Copy:

- `dev` → `main` for expensive Windows **ship** builds; cheap tests on every PR
- release-please on push to `main`; `[skip ci]` on bot version commits
- Fail the release if `TAURI_SIGNING_PRIVATE_KEY` is missing
- NSIS `.exe` + `.exe.sig`; generate `updater/latest.json`; commit it for `raw.githubusercontent.com`
- Upload installers to the GitHub Release with `gh release upload`
- EAS `production.android.buildType: apk`, Node 22, `EXPO_TOKEN`
- Dependabot grouped minor/patch for npm, cargo, github-actions
- Vitest files beside YAML that assert Node 22, updater job names, no `continue-on-error` on signing

Do **not** copy for v1 (add later if we want a public download page):

- Vercel Blob `upload-to-blob.mjs` / `downloads/latest.json`
- `deploy-install-site.yml`
- Single-package release-please on repo root (reach-Panel is one Tauri app; we have four shippables)
- reach-Panel **companion** auto `bump-version` on every Android path push (causes too many `versionCode` bumps; Plix uses TuRuToDo `decide-release` instead)

---

## Branch and version model

- `main` — always releasable
- `dev` — integration (optional, same as reach-Panel). Full `tauri build` on PRs **only** when `head_ref == dev` and `base_ref == main`
- Conventional commits (`feat:`, `fix:`, `feat(mobile):`) so release-please can bump
- **Independent versions:**
  - `apps/desktop` + `crates/media-server` share **desktop** semver (sidecar is an implementation detail)
  - `apps/mobile` — `plix-mobile-vX.Y.Z` tags
  - `apps/android-tv` — `plix-tv-vX.Y.Z` tags
- Extra-files like reach-Panel: bump `apps/desktop/src-tauri/tauri.conf.json` `$.version` and the desktop/server `Cargo.toml` `$.package.version` together

---

## How each app builds and updates

```mermaid
flowchart LR
  pr[PR] --> tests[Path filtered tests]
  main[Push main] --> rp[release-please]
  rp -->|desktop tag| win[Windows Tauri signed NSIS]
  win --> ghRel[GitHub Release]
  win --> latest[updater/latest.json]
  latest --> tauriUp[Desktop in-app updater]
  rp -->|mobile tag| eas[EAS Build APK]
  eas --> ghRel
  eas --> ota[EAS Update JS channel]
  rp -->|tv tag| gradle[Gradle assembleRelease]
  gradle --> ghRel
```

- **Desktop (Slice 1, Mac in Slice 7):** `tauri build` on `windows-latest`. Users update via Tauri updater plugin reading `updater/latest.json` (GitHub raw URL). Signing key required. MSI + NSIS like reach-Panel.
- **Phone (Slice 3):** PR: `npm test` in `apps/mobile`. Release tag: EAS Build APK (copy reach-Panel `release-android.yml`). **OTA:** see section below. First production APK must already include `expo-updates` or later OTAs cannot apply.
- **Android TV (Slice 4):** Not Expo. **No OTA.** Every change is a new APK.
- **media-server:** CI `scripts/ci/unit.ps1` (`cargo test --workspace`, clippy, rustfmt, desktop vitest). Shipped only inside the desktop bundle (`externalBin`).

---

## Tests and security (yes — required)

reach-Panel runs unit-ish checks (`npm run test:blob`) on PRs and a full Tauri build on `dev` → `main`. It does **not** run CodeQL, `cargo audit`, or secret scanning in workflows. Plix will, because this repo has a LAN media server plus multiple clients.

Same commands locally and in Actions. No “CI-only” test magic.

### Scripts (Windows-first; bash wrappers optional)

- Create: `scripts/ci/unit.ps1` — `cargo test --workspace --lib --bins`; `cargo fmt --check`; `cargo clippy --workspace -- -D warnings`; `npx vitest run` in `apps/desktop` (and later mobile).
- Create: `scripts/ci/integration.ps1` — `cargo test --workspace --test '*'` (Axum oneshot, Range stream fixture, scan fixture from Slice 1). Does **not** spawn a real TV or mpv. Optional later: boot `media-server`, `GET /health`, one Range request.
- Create: `scripts/ci/security.ps1` — `cargo audit` (install `cargo-audit` if missing); `npm audit --audit-level=high` in each package.json workspace; fail on high/critical. Do not `--force` or ignore without a documented `audit.toml` / `.nsprc` exception.
- Create: `.github/workflows/security.yml` — CodeQL (`javascript-typescript` + `rust`) on PR + weekly cron; `gitleaks/gitleaks-action` or `trufflesecurity/trufflehog` on PR (fail on verified secrets). GitHub secret scanning / push protection enabled on the repo (settings, not YAML).

| When | Unit | Integration | Security |
| --- | --- | --- | --- |
| Every PR (path-filtered) | yes | yes (crate/API tests) | gitleaks + npm/cargo audit |
| Push `main` | yes | yes | CodeQL + audits |
| Weekly cron | no | no | CodeQL + full audits |
| `dev` → `main` PR | plus unsigned Tauri bundle | plus unsigned Tauri bundle | same as PR |

Do **not** run DAST/pentests, Snyk paid, or container Trivy (no Docker in v1). Clippy `-D warnings` is the Rust SAST gate; CodeQL is the extra GitHub-standard scan.

### Task 1b: Wire scans

- [ ] Contract test: `ci.yml` contains `scripts/ci/unit.ps1` and `scripts/ci/integration.ps1`.
- [ ] Contract test: `security.yml` contains `github/codeql-action` and `cargo audit`.
- [ ] Red `tdd-run --file .github/workflows/security.yml.test.ts --expect red` then write YAML.
- [ ] `cargo audit` failure fails the job. Known false positives go in `advisory-db` ignore with a comment + expiry, not `continue-on-error`.
- [ ] Fork PRs: CodeQL `pull_request` from forks uses `fail-open` for missing permissions; never pass signing secrets.

---

## Workflow files to create

- Create: `.github/workflows/ci.yml` — PR tests
- Create: `.github/workflows/ci.yml.test.ts`
- Create: `.github/workflows/release-desktop.yml` — reach-Panel `release.yml` minus Blob
- Create: `.github/workflows/release-desktop.yml.test.ts`
- Create: `.github/workflows/release-mobile.yml` — when Slice 3 exists (from `release-android.yml`, paths `apps/mobile/**`)
- Create: `.github/workflows/release-android-tv.yml` — when Slice 4 exists
- Create: `.github/release-please-config.json` — packages `.` no; packages `apps/desktop`, `apps/mobile`, `apps/android-tv`
- Create: `.release-please-manifest.json`
- Create: `.github/dependabot.yml` — npm dirs `/apps/desktop` and `/apps/mobile`; cargo `/`; actions `/`; later gradle
- Create: `.github/scripts/generate-latest-json.mjs` — copy from reach-Panel
- Create: `scripts/ci/unit.ps1`
- Create: `scripts/ci/integration.ps1`
- Create: `scripts/ci/security.ps1`
- Create: `.github/workflows/security.yml`
- Create: `.github/workflows/security.yml.test.ts`
- Modify: `apps/desktop` `tauri.conf.json` plugins.updater endpoint

### Task 1: PR `ci.yml`

**Paths:**

- `crates/**`, `Cargo.toml`, `Cargo.lock` → job `rust-test` (`windows-latest` or `ubuntu-latest` if ffmpeg not required for unit tests; prefer ubuntu for speed, windows if tests need Win APIs)
- `apps/desktop/**` → job `desktop-unit` (`npm ci`, `npx vitest run`)
- `.github/workflows/**` → job `workflow-contracts` (`vitest` on `*.yml.test.ts`)
- Later: `apps/mobile/**`, `apps/android-tv/**`

Always: `actions/checkout@v7`, `setup-node@v6` `node-version: 22` `cache: npm`, `dtolnay/rust-toolchain@stable` with `clippy` + `rustfmt` components, `swatinem/rust-cache@v2` `workspaces: crates`. Jobs call `pwsh scripts/ci/unit.ps1` and `pwsh scripts/ci/integration.ps1` (not ad-hoc `cargo test` inline).

- [ ] **Step 1:** Vitest contract: `ci.yml` contains `scripts/ci/unit.ps1`, `scripts/ci/integration.ps1`, and `node-version: 22`.
- [ ] **Step 2:** `tdd-run --file .github/workflows/ci.yml.test.ts --expect red`
- [ ] **Step 3:** Write `ci.yml`.
- [ ] **Step 4:** Green.
- [ ] Optional job `tauri-windows` with `if: github.base_ref == 'main' && github.head_ref == 'dev'` copying reach-Panel `build.yml` (upload MSI/NSIS artifacts, **unsigned** OK on PR).

### Task 2: release-please

- [ ] Config `release-type: node` for desktop (has `package.json`) with extra-files Tauri/Cargo versions; `release-type: node` mobile; android-tv `release-type: simple` or gradle extra-file `versionName`.
- [ ] `include-component-in-tag: true` so tags are `desktop-v1.2.3` / `mobile-v1.2.3` / `android-tv-v1.2.3`.
- [ ] Contract test: `release-please-config.json` lists all three package paths.

### Task 3: Desktop signed release + updater

Copy reach-Panel `release.yml` jobs: `release-please` → `validate-release-secrets` → `build-windows` (`TAURI_SIGNING_*`) → `publish-updater-metadata`.

- [ ] Contract tests: YAML contains `publish-updater-metadata`, `generate-latest-json.mjs`, `gh release upload`, **does not** contain `continue-on-error: true` on signing; Node 22.
- [ ] Endpoint in Tauri config: `https://raw.githubusercontent.com/<org>/<repo>/main/updater/latest.json` (same reliability note as reach-Panel).
- [ ] Context7 Tauri 2 updater plugin before writing `tauri.conf.json`.
- [ ] Secrets: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. No Blob/Vercel required.

### Task 4: Mobile EAS — do not bump version on every Android change

**Do not copy** reach-Panel companion `bump-version.mjs` on every `companion/**` push. That is the TuRuToDo failure mode: `version` / `versionCode` climb on JS-only work, EAS builds burn quota, and `runtimeVersion.policy: appVersion` then **blocks OTA** (old APKs look for the previous runtime).

**Copy** [TuRuToDo](E:\c backup 4 10 25\code\3.React Native\TuRuToDo) `scripts/decide-release.mjs` + `release-android.yml` into `apps/mobile/scripts/`.

Industry split (this is the normal fix):

- **Store/binary identity:** `expo.version` + Android `versionCode` (derived `major*10000+minor*100+patch`, minor/patch 0–99). Bump **only when an APK is built**.
- **JS identity:** EAS Update on channel `production`, same `runtimeVersion`. No version bump.
- **`runtimeVersion.policy`: `appVersion`** (same as TuRuToDo). OTA applies only to APKs with that `version`. After an APK bump, publish a new OTA line for the new runtime; old APKs keep getting OTAs for the old runtime until users upgrade the binary.

CI on `main` for `apps/mobile/**` (after Slice 3 exists):

```
node apps/mobile/scripts/decide-release.mjs --check
→ mode=none | ota | apk
```

Rules (ship range = since last `mobile-v*` **or** `mobile-ota-*` tag):

1. No feat/fix/release/BREAKING → `none`
2. Native paths or `[apk]` / `release:` / BREAKING → `apk` (wins over `[ota]`)
3. Else JS/assets → `ota` (no bump)

Native path list (Plix): `apps/mobile/app.config.ts`, `eas.json`, `package.json`, `package-lock.json`, `plugins/`, `android/`, `ios/`, `src/versioning.ts`, splash/icon assets.

APK path: bump files → `[skip ci]` commit → `eas build` → GitHub Release tag `mobile-v<semver>`. Semver bump is computed from commits since last **`mobile-v*` only**, so OTAs already shipped still produce a minor/patch on the next binary (TuRuToDo two-range rule).

OTA path: `eas update --channel production --platform android --non-interactive --message "..."` then tag `mobile-ota-<currentVersion>-<run_id>` so the next push does not republish.

First production APK **must** include `expo-updates` + `updates.url` + `runtimeVersion` or later OTAs never apply (TuRuToDo README).

**Android TV:** no Expo OTA. Bump `versionCode` only on `android-tv-v*` tags, never on PR CI.

- [ ] Port `decide-release.mjs` tests from TuRuToDo (or write equivalent): JS-only feat → `ota` and `new_version` empty; `android/` change → `apk`; second push after `mobile-ota-*` tag → `none`.
- [ ] Contract test: `release-mobile.yml` contains `decide-release.mjs` and does **not** bump version when `mode=ota`.
- [ ] `eas.json`: `appVersionSource: local`; `production.channel: production`; `preview.channel: preview`.
- [ ] Optional PR preview: Expo’s `eas update --auto` on pull_request (preview channel only). Do not bump version on PRs.

### Task 5: Android TV Gradle (Slice 4) + Dependabot

- [ ] `gradlew test` on PR; `assembleRelease` on `android-tv-v*` tag (keystore secrets when we stop using debug signing).
- [ ] Dependabot: weekly grouped minor/patch; cargo ignore GTK stack **not** needed on Windows-only until Slice 7 Linux (reach-Panel ignores glib/gtk — skip that block until we add Linux).

---

## Secrets checklist

Required for first desktop release: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

When Slice 3 ships: `EXPO_TOKEN` (and EAS project id in `app.config` / secret).

Optional later (copy reach-Panel install site): `BLOB_READ_WRITE_TOKEN`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.

Android TV Play Store later: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`.

Never log secrets. Fail closed if missing (reach-Panel `validate-release-secrets`).

---

## Global constraints

- TDD workflow contracts before filling YAML (reach-Panel `*.yml.test.ts`).
- Pin Actions to major versions already used there (`checkout@v7` on desktop workflows; keep mobile on Expo action’s documented checkout if it still wants v4).
- No production deploys from fork PRs (`pull_request` from forks must not see signing secrets).
- `[skip ci]` only on release-please / version-bump bot commits.
- Fetch current Tauri updater + EAS docs at implement time; do not copy reach-Panel Tauri 1 APIs if this app is Tauri 2.

## Cost (mostly free; not unlimited)

The **software** is free (Actions YAML, cargo-audit, npm audit, gitleaks, Dependabot, release-please, Tauri signing keys you generate). **Compute and cloud builds** are free only inside quotas.

- **Public GitHub repo + standard hosted runners:** Actions minutes are **$0** (including Windows). CodeQL, secret scanning, Dependabot: **$0**.
- **Private repo (GitHub Free):** **2,000 Actions minutes/month**, then billed. Windows jobs eat that faster than Linux. CodeQL / GitHub code scanning on **private** repos needs **paid GitHub Code Security / Advanced Security** — skip CodeQL on private Free; keep `cargo audit`, `npm audit`, gitleaks (OSS, $0).
- **Expo EAS Free:** **15 Android + 15 iOS cloud builds/month**, low-priority queue, 1K update MAUs. Extra builds do not silently bill; they **stop** until next month, you upgrade (Starter ~$19), or you build locally.
- **Android TV:** `gradlew` on GitHub Linux runners — Actions minutes only, no EAS.
- **Not free later:** Apple Developer Program, Play Console, Vercel/Blob if we copy reach-Panel’s install site.

Stay on the free path: public repo **or** private with Linux unit/integration/audit on every PR; unsigned Windows Tauri **only** on `dev` → `main`; EAS APK only on mobile release tags, not every commit.

## Out of scope

Play Store / App Store review, Vercel download page, Blob CDN, Linux Tauri, self-hosted runners, paid Snyk, DAST/pentest, container image scanning.
