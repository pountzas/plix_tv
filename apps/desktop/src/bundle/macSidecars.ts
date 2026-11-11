export const MAC_SIDECAR_NAMES = ['ffmpeg', 'ffprobe', 'mpv'] as const

const MAC_TARGET_TRIPLES = ['aarch64-apple-darwin', 'x86_64-apple-darwin'] as const

export function macSidecarFileNames(): string[] {
  const names: string[] = []
  for (const sidecar of MAC_SIDECAR_NAMES) {
    for (const triple of MAC_TARGET_TRIPLES) {
      names.push(`${sidecar}-${triple}`)
    }
  }
  return names
}
