export const WINDOWS_SIDECAR_NAMES = ['ffmpeg', 'ffprobe', 'mpv'] as const

export const WINDOWS_TARGET_TRIPLE = 'x86_64-pc-windows-msvc'

/** Must match `FFMPEG_ROOT` in `scripts/download-windows-sidecars.mjs`. */
export const WINDOWS_FFMPEG_ARCHIVE_ROOT =
  'ffmpeg-N-129944-ge061d2c014-win64-lgpl'

export function windowsSidecarFileNames(): string[] {
  return WINDOWS_SIDECAR_NAMES.map((name) => `${name}-${WINDOWS_TARGET_TRIPLE}.exe`)
}
