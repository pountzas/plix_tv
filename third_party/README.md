# Third-party binaries (Windows)

Place host binaries here for local development. **Do not commit** the executables.

| Binary | Required for | Notes |
|--------|----------------|-------|
| `ffprobe.exe` | Media probe | Copied into the desktop bundle by the Windows sidecar script |
| `mpv.exe` | Desktop playback | Same script. The mpv player is a separate change |
| `ffmpeg.exe` | Remux and HLS | Same script |

## Naming

Use exactly:

- `ffprobe.exe`
- `mpv.exe`
- `ffmpeg.exe`

## Source

Obtain official builds from upstream projects (FFmpeg / mpv). This folder is a drop zone only — binaries are not vendored in git. Archive names and licenses are in `apps/desktop/src-tauri/binaries/README.md`.

From `apps/desktop`, copy this folder onto the Tauri target-triple filenames:

```
node scripts/download-windows-sidecars.mjs --from ../../third_party src-tauri/binaries
```
