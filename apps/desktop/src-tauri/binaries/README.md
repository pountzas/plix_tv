# Sidecar binaries

Tauri `bundle.externalBin` expects on-disk names `name-$TARGET_TRIPLE`, with `.exe` on Windows. Host triple: `rustc --print host-tuple`.

Do not commit real binaries. Everything in this folder except `.gitkeep` and this file is gitignored.

## media-server

Build `media-server` and place the host file here, for example `media-server-x86_64-pc-windows-msvc.exe`. The download script below does not fetch `media-server`.

On Windows the desktop crate will not compile (`cargo check`, `tauri dev`, `tauri build`) until all four files exist: `media-server`, `ffmpeg`, `ffprobe`, and `mpv`, each with the `-x86_64-pc-windows-msvc.exe` suffix. Empty placeholder files are enough for `cargo check`; a release build needs the real executables.

## Windows playback sidecars

`tauri.conf.json` lists `binaries/media-server`, `binaries/ffmpeg`, `binaries/ffprobe`, and `binaries/mpv`. That is the Windows bundle. On disk for `x86_64-pc-windows-msvc`:

- `ffmpeg-x86_64-pc-windows-msvc.exe`
- `ffprobe-x86_64-pc-windows-msvc.exe`
- `mpv-x86_64-pc-windows-msvc.exe`

`tauri.linux.conf.json` replaces `externalBin` with `binaries/media-server` only, so a Linux bundle does not look for these Windows tools. `externalBin` is replaced, not appended. macOS does the same in `tauri.macos.conf.json` with Darwin triples and no `.exe`.

From `apps/desktop`, print the paths:

```
node scripts/download-windows-sidecars.mjs --print src-tauri/binaries
```

Copy exes you already have (the `third_party/` drop zone uses the plain names `ffmpeg.exe`, `ffprobe.exe`, and `mpv.exe`):

```
node scripts/download-windows-sidecars.mjs --from ../../third_party src-tauri/binaries
```

From `apps/desktop`, print the pinned sources (archive URL, archive SHA-256, unpack steps, and extracted exe SHA-256):

```
node scripts/download-windows-sidecars.mjs --print-sources
```

Download with no `PLIX_URL_WINDOWS_*_ARCHIVE` set. The script fetches the pinned HTTPS URLs, checks the SHA-256 of each archive while streaming into `<archive>.part`, extracts the binary onto the sidecar name, then checks each exe SHA-256:

```
node scripts/download-windows-sidecars.mjs src-tauri/binaries
```

Optional overrides (per archive):

- `PLIX_URL_WINDOWS_FFMPEG_ARCHIVE` and `PLIX_SHA256_WINDOWS_FFMPEG_ARCHIVE`
- `PLIX_URL_WINDOWS_MPV_ARCHIVE` and `PLIX_SHA256_WINDOWS_MPV_ARCHIVE`

Member-specific overrides use the sidecar file stem (`PLIX_UNPACK_FFMPEG_X86_64_PC_WINDOWS_MSVC`, `PLIX_EXE_SHA256_*`, and the same pattern for ffprobe/mpv). Overriding the mpv unpack to `zip:mpv.exe` is useful on Linux when cross-compiling without `7z`.

The mpv archive is **7z**; install [7-Zip](https://www.7-zip.org/) on Windows or `p7zip-full` on Linux (`sudo apt install p7zip-full`). Set `PLIX_7Z_PATH` if the `7z` binary is not on `PATH`.

Where the builds come from:

- **ffmpeg.exe and ffprobe.exe:** bytes from [FFmpeg-Builds/FFmpeg-Builds](https://github.com/FFmpeg-Builds/FFmpeg-Builds) release `autobuild-2026-12-13-12-49`, asset `ffmpeg-N-129944-ge061d2c014-win64-lgpl.zip` (one zip with `ffmpeg-N-129944-ge061d2c014-win64-lgpl/bin/ffmpeg.exe` and `.../bin/ffprobe.exe`). Upstream deletes dated autobuilds; CI downloads our mirror on [release `sidecars-windows-ffmpeg-N-129944`](https://github.com/pountzas/plix_tv/releases/tag/sidecars-windows-ffmpeg-N-129944) (prerelease, not a `desktop-v*` tag). Do not delete that release. The script pins archive and exe hashes. Use `--from` if you extracted the zip yourself.
- **mpv.exe:** [shinchiro mpv-winbuild](https://github.com/shinchiro/mpv-winbuild-cmake/releases) tag `20261111`, asset `mpv-x86_64-20261111-git-bcde6b93cc.7z`, linked from [mpv's Windows install notes](https://mpv.io/installation/). The archive member is `mpv.exe`. mpv is GPL-2.0-or-later. `windows-latest` runners include 7-Zip.
- **Licenses:** the installer redistributes LGPL (FFmpeg) and GPL (mpv) binaries. `bundle.resources` includes `src-tauri/licenses/`: `LGPL-2.1.txt`, `GPL-2.0.txt`, and `SOURCES.md` with the pinned upstream links.

After `tauri build`, Tauri strips the target triple. The installed names beside `media-server.exe` are `ffmpeg.exe`, `ffprobe.exe`, and `mpv.exe`. `resolve_tool` uses `ffmpeg.exe` and `ffprobe.exe` from the directory that contains `media-server` when those files are present, and otherwise uses `PATH`.

## macOS playback sidecars

`tauri.macos.conf.json` lists the same four `externalBin` entries. On disk there is no `.exe`. The names are `name-$TARGET_TRIPLE` for `aarch64-apple-darwin` and `x86_64-apple-darwin`:

- `ffmpeg-aarch64-apple-darwin` and `ffmpeg-x86_64-apple-darwin`
- `ffprobe-aarch64-apple-darwin` and `ffprobe-x86_64-apple-darwin`
- `mpv-aarch64-apple-darwin` and `mpv-x86_64-apple-darwin`

From `apps/desktop`, print the paths or the pinned sources (URL, SHA-256 of the downloaded archive, and the unpack steps):

```
node scripts/download-mac-sidecars.mjs --print src-tauri/binaries
node scripts/download-mac-sidecars.mjs --print-sources
```

Download with no `PLIX_URL_*` set. The script fetches the pinned HTTPS URLs, checks the SHA-256 of each archive while streaming into `<file>.part`, and only then extracts the binary onto the sidecar name:

```
node scripts/download-mac-sidecars.mjs src-tauri/binaries
```

Hyphens in the file stem become underscores. An env var overrides that one field:

- `PLIX_URL_*` is the raw sidecar bytes, not a zip, unless `PLIX_UNPACK_*` is also set. Overriding the URL drops the pinned unpack steps.
- `PLIX_SHA256_*` is the SHA-256 of those downloaded bytes. Overriding the URL without this uses the pinned archive hash, so the check fails closed.
- `PLIX_UNPACK_*` is space-separated `zip:<entry>` and `tar.gz:<entry>` steps, applied after the hash matches. Example: `zip:mpv.tar.gz tar.gz:mpv.app/Contents/MacOS/mpv`.
- `PLIX_LIB_PREFIX_*` extracts every regular file under that tar path into `lib-<triple>/` next to the sidecar. Overriding the URL drops the pinned prefix unless this is set.

Where the builds come from (pinned, not `latest`):

- **ffmpeg and ffprobe:** [Martin Riedl's FFmpeg builds](https://ffmpeg.martin-riedl.de/), release `9.0.2`. BtbN's pinned Windows tag has no macOS artifacts. These zips are one binary each (`ffmpeg` or `ffprobe`). The build is `--enable-gpl --enable-version3 --enable-libx264` (and OpenSSL), so it is GPL-3.0, not the LGPL Windows build. `licenses/GPL-3.0.txt` ships with the bundle for that reason. Arm64 id `1789931890_9.0.2`, Intel id `1789931006_9.0.2`.
- **mpv:** [mpv v0.42.0](https://github.com/mpv-player/mpv/releases/tag/v0.42.0) first-party CI assets `mpv-v0.42.0-macos-15-arm.zip` and `mpv-v0.42.0-macos-15-intel.zip` (not the moving `git-release` tag). Each zip contains `mpv.tar.gz`. The script extracts `mpv.app/Contents/MacOS/mpv` and every file under `mpv.app/Contents/MacOS/lib/` into `lib-<triple>/` (`lib-aarch64-apple-darwin` or `lib-x86_64-apple-darwin`). Those dylibs are loaded as `@executable_path/lib/...`. On a Mac, the script also copies the host triple's directory onto `lib/`. `bundle.macOS.files` maps `binaries/lib` to `Contents/MacOS/lib`. Before a build for the other arch, copy that arch's `lib-<triple>` onto `lib`. mpv is GPL-2.0-or-later. The sidecars are chmod `0755` after download.

`media-server` runs `ffmpeg` and `ffprobe` from the directory that contains its own executable when those files are present, and otherwise uses `PATH`.
