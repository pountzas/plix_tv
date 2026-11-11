# Sidecar binaries

Tauri `bundle.externalBin` expects on-disk names `name-$TARGET_TRIPLE`, with `.exe` on Windows. Host triple: `rustc --print host-tuple`.

Do not commit real binaries. Everything in this folder except `.gitkeep` and this file is gitignored.

## media-server

Build `media-server` and place the host file here, for example `media-server-x86_64-pc-windows-msvc.exe`. The download script below does not fetch `media-server`.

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

Or download each executable. `PLIX_URL_*` must point at the `.exe` itself, not a zip or 7z. Hyphens in the file stem become underscores:

- `PLIX_URL_FFMPEG_X86_64_PC_WINDOWS_MSVC`
- `PLIX_URL_FFPROBE_X86_64_PC_WINDOWS_MSVC`
- `PLIX_URL_MPV_X86_64_PC_WINDOWS_MSVC`

```
node scripts/download-windows-sidecars.mjs src-tauri/binaries
```

CI and release jobs set those three variables, or extract the archives below and call `--from`.

Where the builds come from:

- **ffmpeg.exe and ffprobe.exe:** [BtbN FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds/releases), asset `ffmpeg-master-latest-win64-lgpl.zip`, paths `bin/ffmpeg.exe` and `bin/ffprobe.exe`. That asset is an LGPL Windows x64 build. Extract it before download or `--from`.
- **mpv.exe:** [shinchiro mpv-winbuild](https://github.com/shinchiro/mpv-winbuild-cmake/releases), linked from [mpv's Windows install notes](https://mpv.io/installation/). An `mpv-x86_64-*.7z` archive contains `mpv.exe`. mpv is GPL-2.0-or-later. Extract it the same way.

After `tauri build`, Tauri strips the target triple. The installed names beside `media-server.exe` are `ffmpeg.exe`, `ffprobe.exe`, and `mpv.exe`. `resolve_tool` uses `ffmpeg.exe` and `ffprobe.exe` from the directory that contains `media-server` when those files are present, and otherwise uses `PATH`.

## macOS playback sidecars

macOS playback sidecars live in `tauri.macos.conf.json`. On disk the files are `name-$TARGET_TRIPLE` for `aarch64-apple-darwin` and `x86_64-apple-darwin`. Download them on a Mac with `node scripts/download-mac-sidecars.mjs src-tauri/binaries` after setting `PLIX_URL_<FILE_NAME>` (hyphens become underscores). `media-server` runs `ffmpeg` and `ffprobe` from the directory that contains its own executable when those files are present, and otherwise uses `PATH`.
