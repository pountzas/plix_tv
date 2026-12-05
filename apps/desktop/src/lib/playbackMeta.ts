export function formatVideoResolutionLabel(
  height: number | null | undefined,
): string | null {
  if (height === null || height === undefined || height <= 0) {
    return null
  }
  if (height >= 2160) {
    return '4K'
  }
  if (height >= 1440) {
    return '1440p'
  }
  if (height >= 1080) {
    return '1080p'
  }
  if (height >= 720) {
    return '720p'
  }
  if (height >= 480) {
    return '480p'
  }
  return `${height}p`
}