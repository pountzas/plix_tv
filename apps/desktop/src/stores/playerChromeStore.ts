import { create } from 'zustand'
import type { MediaKindDto, PlaybackModeDto } from '../api/types'

export type PlaybackContext = {
  mediaId: string
  mediaKind: MediaKindDto
  title: string
  year?: number | null
  playbackMode: PlaybackModeDto
  videoHeight?: number | null
}

export type PlayerChromeState = {
  streamUrl: string | null
  playbackStartMs: number | null
  playbackContext: PlaybackContext | null
  setStreamUrl: (
    streamUrl: string | null,
    options?: {
      playbackStartMs?: number | null
      context?: PlaybackContext | null
    },
  ) => void
}

export const usePlayerChromeStore = create<PlayerChromeState>()((set) => ({
  streamUrl: null,
  playbackStartMs: null,
  playbackContext: null,
  setStreamUrl: (streamUrl, options) => {
    set({
      streamUrl,
      playbackStartMs:
        streamUrl == null ? null : (options?.playbackStartMs ?? null),
      playbackContext: streamUrl == null ? null : (options?.context ?? null),
    })
  },
}))