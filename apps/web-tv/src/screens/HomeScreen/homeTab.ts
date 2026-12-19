/** Paper frame `2-0` home tabs (no Memories / Greek TV on web TV). */
export type HomeTab = 'home' | 'movies' | 'tvShows' | 'settings'

export const HOME_TABS: HomeTab[] = ['home', 'movies', 'tvShows', 'settings']

export function homeTabLabel(tab: HomeTab): string {
  switch (tab) {
    case 'home':
      return 'Home'
    case 'movies':
      return 'Movies'
    case 'tvShows':
      return 'TV Shows'
    case 'settings':
      return 'Settings'
    default: {
      const exhaustive: never = tab
      return exhaustive
    }
  }
}