import type { MediaVersionDto } from '../api/types'

export function shouldShowMovieVersionsPicker(
  versions: MediaVersionDto[],
): boolean {
  return versions.length > 1
}

export function pickDefaultMovieVersionId(
  versions: MediaVersionDto[],
): string | null {
  if (versions.length === 0) {
    return null
  }
  let best = versions[0]
  for (const version of versions) {
    const height = version.height ?? 0
    const bestHeight = best.height ?? 0
    if (height > bestHeight) {
      best = version
    }
  }
  return best.id
}

export function formatVersionsSectionTitle(versionCount: number): string {
  const label = versionCount === 1 ? 'file' : 'files'
  return `Versions · ${versionCount} ${label}`
}

export function formatVersionOptionTitle(version: MediaVersionDto): string {
  const label = version.label.trim()
  if (label !== '') {
    return label
  }
  return version.fileName
}

export function formatVersionOptionSubtitle(version: MediaVersionDto): string {
  const parts: string[] = []
  const edition = version.edition?.trim()
  if (edition != null && edition !== '' && edition !== version.label.trim()) {
    parts.push(edition)
  }
  parts.push(version.fileName)
  parts.push('direct play in mpv')
  return parts.join(' · ')
}