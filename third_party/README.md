# Third-party binaries (Windows)

Place host binaries here for local development. **Do not commit** the executables.

| Binary | Required for | Notes |
|--------|----------------|-------|
| `ffprobe.exe` | Slice 1 media probe | Bundled/copied into the app layout in later tasks |
| `mpv.exe` | Slice 1 desktop playback | Player loads stream URL, not file paths |
| `ffmpeg.exe` | Slice 6+ | Optional until transcode work |

## Naming

Use exactly:

- `ffprobe.exe`
- `mpv.exe`
- `ffmpeg.exe` (optional until Slice 6)

## Source

Obtain official builds from upstream projects (FFmpeg / mpv). This folder is documentation and a drop zone only — binaries are not vendored in git.
