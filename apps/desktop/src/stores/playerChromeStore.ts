import { create } from 'zustand'

export type PlayerChromeState = {
  streamUrl: string | null
  playbackStartMs: number | null
  setStreamUrl: (
    streamUrl: string | null,
    playbackStartMs?: number | null,
  ) => void
}

export const usePlayerChromeStore = create<PlayerChromeState>()((set) => ({
  streamUrl: null,
  playbackStartMs: null,
  setStreamUrl: (streamUrl, playbackStartMs = null) => { set({
      streamUrl,
      playbackStartMs:
        streamUrl == null ? null : (playbackStartMs ?? null),
    }); },
}))
