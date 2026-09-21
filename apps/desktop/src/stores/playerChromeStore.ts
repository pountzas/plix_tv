import { create } from 'zustand'

export type PlayerChromeState = {
  streamUrl: string | null
  setStreamUrl: (streamUrl: string | null) => void
}

export const usePlayerChromeStore = create<PlayerChromeState>()((set) => ({
  streamUrl: null,
  setStreamUrl: (streamUrl) => set({ streamUrl }),
}))
