import type { MediaVersionDto } from '../api/types'

export function resolveTitlePlaybackMediaId(
  catalogMediaId: string,
  versions: MediaVersionDto[],
  selectedFileId?: string,
): string {
  if (versions.length === 0) {
    return catalogMediaId
  }
  if (versions.length === 1) {
    return versions[0].id
  }
  if (selectedFileId === undefined || selectedFileId.trim() === '') {
    throw new Error('choose a version before playback')
  }
  return selectedFileId
}