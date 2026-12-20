import type { MediaVersionDto, PlaybackModeDto } from '../api/types'

export function shouldShowVersionPicker(versions: MediaVersionDto[]): boolean {
  return versions.length > 1
}

export function titleVersionPickerIntro(title: string, fileCount: number): string {
  return `${title} has ${fileCount} files. Plix picks the highest resolution this phone can direct-play.`
}

export function formatVersionPlayHint(mode: PlaybackModeDto): string {
  if (mode === 'direct_play') {
    return 'Plays directly on this phone'
  }
  return 'Needs conversion on this phone (later)'
}

function versionHeight(version: MediaVersionDto): number {
  return version.height ?? 0
}

export function pickDefaultVersionId(
  versions: MediaVersionDto[],
  playModeById: Map<string, PlaybackModeDto>,
): string {
  if (versions.length === 0) {
    throw new Error('no versions')
  }
  const directPlay = versions.filter(
    (version) => playModeById.get(version.id) === 'direct_play',
  )
  const pool = directPlay.length > 0 ? directPlay : versions
  const sorted = [...pool].sort((a, b) => versionHeight(b) - versionHeight(a))
  return sorted[0]?.id ?? versions[0].id
}

export function playVersionButtonLabel(label: string): string {
  return `Play ${label}`
}