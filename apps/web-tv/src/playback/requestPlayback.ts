import type { MediaKindDto } from '@plix/api'

export type PlaybackRequest = {
  mediaId: string
  mediaKind: MediaKindDto
  positionMs: number
  title?: string
}

type PlaybackListener = (request: PlaybackRequest) => void

let playbackListener: PlaybackListener | null = null

export function setPlaybackRequestListener(listener: PlaybackListener | null): void {
  playbackListener = listener
}

export function requestPlayback(request: PlaybackRequest): void {
  playbackListener?.(request)
}