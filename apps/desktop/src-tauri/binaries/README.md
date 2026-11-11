# Sidecar binaries (Task 0 stub)

Tauri `bundle.externalBin` expects on-disk names:

`media-server-<target-triple>.exe` on Windows (e.g. `media-server-x86_64-pc-windows-msvc.exe`).

Host triple: `rustc --print host-tuple`.

Place a built `media-server` here in later tasks. Empty placeholders satisfy `cargo check` / bundler path checks only — do not commit real binaries.

macOS playback sidecars live in `tauri.macos.conf.json` (`externalBin` is replaced, not appended). On disk the files are `name-$TARGET_TRIPLE` for `aarch64-apple-darwin` and `x86_64-apple-darwin`. Download them on a Mac with `node scripts/download-mac-sidecars.mjs src-tauri/binaries` after setting `PLIX_URL_<FILE_NAME>` (hyphens become underscores). `media-server` runs `ffmpeg` and `ffprobe` from the directory that contains its own executable when those files are present, and otherwise uses `PATH`.
