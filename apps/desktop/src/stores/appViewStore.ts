import { create } from 'zustand'

export type AppViewId =
  | 'movies'
  | 'tv-shows'
  | 'greek-free-tv'
  | 'memories'
  | 'libraries'
  | 'server-devices'
  | 'settings'

export type AppViewState = {
  view: AppViewId
  setView: (view: AppViewId) => void
}

export const useAppViewStore = create<AppViewState>()((set) => ({
  view: 'movies',
  setView: (view) => { set({ view }); },
}))