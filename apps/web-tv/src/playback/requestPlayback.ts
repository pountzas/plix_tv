import type { MediaKindDto } from '@plix/api'

/** Stub for #214 — starts playback once the web TV player exists. */
export function requestPlayback(_request: {
  mediaId: string
  mediaKind: MediaKindDto
  positionMs: number
}): void {
  // Intentionally empty until the player screen lands.
}