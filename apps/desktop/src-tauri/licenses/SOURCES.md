# Third-party sidecar sources

The desktop installer redistributes these binaries. The license texts in this folder ship with the bundle.

## FFmpeg and FFprobe (Windows)

- Upstream release: `autobuild-2026-12-13-12-49` on [FFmpeg-Builds/FFmpeg-Builds](https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/autobuild-2026-12-13-12-49)
- Asset: `ffmpeg-N-129944-ge061d2c014-win64-lgpl.zip`
- Mirror release: `sidecars-windows-ffmpeg-N-129944` (prerelease on pountzas/plix_tv; must not be deleted)
- Mirror URL: https://github.com/pountzas/plix_tv/releases/download/sidecars-windows-ffmpeg-N-129944/ffmpeg-N-129944-ge061d2c014-win64-lgpl.zip
- Files: `bin/ffmpeg.exe`, `bin/ffprobe.exe`
- License: LGPL-2.1-or-later (`LGPL-2.1.txt`)

## mpv (Windows)

- Release: `20261111`
- Asset: `mpv-x86_64-20261111-git-bcde6b93cc.7z`
- URL: https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261111/mpv-x86_64-20261111-git-bcde6b93cc.7z
- File: `mpv.exe`
- License: GPL-2.0-or-later (`GPL-2.0.txt`)

## FFmpeg and FFprobe (macOS)

Release `9.0.2` from [Martin Riedl](https://ffmpeg.martin-riedl.de/). One zip per binary. SHA-256 is of the zip. The member inside the zip is `ffmpeg` or `ffprobe`. Configured with `--enable-gpl --enable-version3 --enable-libx264` and OpenSSL, so the binary is GPL-3.0 (`GPL-3.0.txt`), not the LGPL Windows build.

- `aarch64-apple-darwin` ffmpeg: https://ffmpeg.martin-riedl.de/download/macos/arm64/1789931890_9.0.2/ffmpeg.zip
- `aarch64-apple-darwin` ffprobe: https://ffmpeg.martin-riedl.de/download/macos/arm64/1789931890_9.0.2/ffprobe.zip
- `x86_64-apple-darwin` ffmpeg: https://ffmpeg.martin-riedl.de/download/macos/amd64/1789931006_9.0.2/ffmpeg.zip
- `x86_64-apple-darwin` ffprobe: https://ffmpeg.martin-riedl.de/download/macos/amd64/1789931006_9.0.2/ffprobe.zip

## mpv (macOS)

- Release: `v0.42.0` (not the moving `git-release` tag)
- Assets: `mpv-v0.42.0-macos-15-arm.zip`, `mpv-v0.42.0-macos-15-intel.zip`
- URLs: https://github.com/mpv-player/mpv/releases/download/v0.42.0/mpv-v0.42.0-macos-15-arm.zip and https://github.com/mpv-player/mpv/releases/download/v0.42.0/mpv-v0.42.0-macos-15-intel.zip
- File: `mpv.app/Contents/MacOS/mpv` inside `mpv.tar.gz` inside the zip, plus `mpv.app/Contents/MacOS/lib/` (dylibs loaded from `@executable_path/lib`).
- License: GPL-2.0-or-later (`GPL-2.0.txt`)
