import type { HomeNavigationTarget } from './screens/HomeScreen/homeNavigation'

export type AppRoute =
  | { screen: 'home' }
  | { screen: 'showDetail'; showId: string }
  | { screen: 'movieDetail'; movieId: string }

export function homeNavigationResult(
  target: HomeNavigationTarget,
):
  | { type: 'route'; route: AppRoute }
  | {
      type: 'playback'
      mediaId: string
      mediaKind: 'movie' | 'episode'
      positionMs?: number
      title?: string
    }
  | { type: 'ignore' } {
  switch (target.kind) {
    case 'showDetail':
      return {
        type: 'route',
        route: { screen: 'showDetail', showId: target.showId },
      }
    case 'playMovie':
      return {
        type: 'route',
        route: { screen: 'movieDetail', movieId: target.movieId },
      }
    case 'settings':
      return { type: 'ignore' }
    case 'resumeContinue':
      return {
        type: 'playback',
        mediaId: target.mediaId,
        mediaKind: target.mediaKind === 'movie' ? 'movie' : 'episode',
        positionMs: target.positionMs,
        title: target.title,
      }
    default: {
      const exhaustive: never = target
      return exhaustive
    }
  }
}