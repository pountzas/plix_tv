# Release workflow notes

This repository is **private** on the GitHub Free plan. Release automation is tuned to avoid paid GitHub features (for example Advanced Security) and to limit Actions minutes (Linux-first CI, no macOS on every pull request).

## Desktop (Windows)

Release Please tags `desktop-v*` on `main`. The `release-desktop` workflow builds signed Windows installers and attaches `latest.json` to the same GitHub Release.

### Release Please bootstrap

The monorepo uses `bootstrap-sha` and a `.release-please-manifest.json` baseline. Until component tags exist, release-please walks all of `main` and hammers the GitHub APIs (slow; can fail with a generic **Server Error**).

Workspace `Cargo.toml` is bumped via an **absolute** extra-files path (`/Cargo.toml`). Paths with `..` are rejected by release-please v17.

After the first promotion to `main` that includes the fixed config, create any **missing** component tags at `bootstrap-sha` (one-time). If `desktop-v0.1.0`, `mobile-v1.0.0`, and `android-tv-v0.4.0` already exist on `origin` at that commit, the script is a no-op.

From a fresh clone, fetch remote tags before pushing so locally missing tags are not recreated:

```bash
git fetch --tags origin
node .github/scripts/bootstrap-release-please-tags.mjs --push
```

(`--push` runs `git fetch --tags origin` for you.) Then re-run the failed **Release desktop** workflow on `main` if needed.

**In-app updates (`tauri-plugin-updater`) are not enabled.** The desktop app does not load the updater plugin, so installs are updated manually from GitHub Releases. If we enable the updater later, publish `latest.json` and release assets from a **separate public repository** (for example `pountzas/plix_tv-releases`) so a private source repo can still ship update metadata over HTTPS without exposing the main codebase.

## Mobile (Android APK)

Binary APKs are produced with `eas build --local` on the GitHub runner (Android SDK on Linux), not EAS cloud builds, to stay within the EAS Free tier. OTA JS updates use **EAS Update** on the Free plan when `decide-release` selects OTA mode. Each `mobile-v*` GitHub Release uploads `fingerprint.json` next to the APK; `decide-release` compares the current `@expo/fingerprint` hash to that file and chooses APK mode when they differ, even for commits that only touch JS.

### OTA (expo-updates)

- **Runtime version:** `runtimeVersion.policy: "fingerprint"` in `apps/mobile/app.json`. The fingerprint changes only when native code or Expo config changes, so an OTA bundle never targets an APK that cannot run it (unlike `appVersion`, which release-please bumps on OTA-only releases).
- **Update URL:** `https://u.expo.dev/<projectId>` (public project id in `extra.eas.projectId`, not a secret). The app checks for updates on each cold start (`checkAutomatically: ON_LOAD`).
- **Channels:** `eas.json` maps build profiles to update channels — `preview` → channel `preview`, `production` → channel `production`. Publish test JS to `preview` first (`eas update --channel preview`), then promote with `eas update:republish` to `production` when ready.
- **EAS Update Free limit:** Expo’s Free tier includes updates for up to **1,000 MAUs**; there is no paid overage on Free — delivery stops at the cap. See [Expo pricing](https://expo.dev/pricing) (checked 2026-11-18). A private LAN media app is expected to stay well under that limit.

## Android TV

Release APKs are built with Gradle on Linux (`release-android-tv`); no EAS quota applies. The desktop release workflow also builds a release-signed TV APK, writes `manifest.json`, bundles both into the Windows installer, and the desktop app copies them into the media-server `updates/android-tv/` folder on first run when the bundled build is newer than what is already on disk.

## Promotion builds (dev → main)

When a pull request from `dev` into `main` **merges**, the `build-apps` workflow builds installable packages for all three apps and publishes them as a single GitHub **prerelease** tagged `promo-<short-sha>` on the merge commit (`--latest=false`, so release-please `desktop-v*` / `mobile-v*` / `android-tv-v*` releases stay the repository’s latest).

Assets: one Windows `.msi`, one `-setup.exe` (unsigned desktop installers, no bundled Android TV APK in the installer), `plix-android-tv-<short-sha>.apk`, and `plix-mobile-<short-sha>.apk`. Release signing secrets are not used; reruns upload with `gh release upload --clobber` to the same tag.

Ordinary PRs, pushes to `dev`, and release-please release merges into `main` do not run `build-apps`. You can also trigger a one-off build with `workflow_dispatch` on `main` after the workflow file exists on the default branch.