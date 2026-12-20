export const WINDOWS_SIDECAR_NAMES = ['ffmpeg', 'ffprobe', 'mpv'] as const

export const WINDOWS_TARGET_TRIPLE = 'x86_64-pc-windows-msvc'

export function windowsSidecarFileNames(): string[] {
  return WINDOWS_SIDECAR_NAMES.map((name) => `${name}-${WINDOWS_TARGET_TRIPLE}.exe`)
}
