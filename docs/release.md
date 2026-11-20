# Release workflow notes

This repository is **private** on the GitHub Free plan. Release automation is tuned to avoid paid GitHub features (for example Advanced Security) and to limit Actions minutes (Linux-first CI, no macOS on every pull request).

## Desktop (Windows)

Release Please tags `desktop-v*` on `main`. The `release-desktop` workflow builds signed Windows installers and attaches `latest.json` to the same GitHub Release.

**In-app updates (`tauri-plugin-updater`) are not enabled.** The desktop app does not load the updater plugin, so installs are updated manually from GitHub Releases. If we enable the updater later, publish `latest.json` and release assets from a **separate public repository** (for example `pountzas/plix_tv-releases`) so a private source repo can still ship update metadata over HTTPS without exposing the main codebase.

## Mobile (Android APK)

Binary APKs are produced with `eas build --local` on the GitHub runner (Android SDK on Linux), not EAS cloud builds, to stay within the EAS Free tier. OTA JS updates still use `eas update` when `decide-release` selects OTA mode.

## Android TV

Release APKs are built with Gradle on Linux (`release-android-tv`); no EAS quota applies. The desktop release workflow also builds a release-signed TV APK, writes `manifest.json`, bundles both into the Windows installer, and the desktop app copies them into the media-server `updates/android-tv/` folder on first run when the bundled build is newer than what is already on disk.