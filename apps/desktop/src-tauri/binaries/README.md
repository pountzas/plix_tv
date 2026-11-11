# Sidecar binaries (Task 0 stub)

Tauri `bundle.externalBin` expects on-disk names:

`media-server-<target-triple>.exe` on Windows (e.g. `media-server-x86_64-pc-windows-msvc.exe`).

Host triple: `rustc --print host-tuple`.

Place a built `media-server` here in later tasks. Empty placeholders satisfy `cargo check` / bundler path checks only — do not commit real binaries.

macOS playback sidecars use the same Tauri 2 rule: `externalBin` lists `binaries/ffmpeg`, `binaries/ffprobe`, and `binaries/mpv` with no triple. On disk the files are `name-$TARGET_TRIPLE` for `aarch64-apple-darwin` and `x86_64-apple-darwin` (no `.exe`). `macSidecarFileNames()` in `apps/desktop/src/bundle/macSidecars.ts` is that list. Download those darwin builds on a Mac; this Windows tree does not vendor them.
