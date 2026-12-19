import type { ContinueWatchingItemDto, MovieDto, ShowDto } from '@plix/api'
import type { FocusRect } from '../../focus/spatial'
import type { HomeTab } from './homeTab'

const CONTINUE_PREFIX = 'poster:cw:'
const MOVIE_PREFIX = 'poster:movie:'
const SHOW_PREFIX = 'poster:show:'
const TAB_PREFIX = 'tab:'

export function focusIdForContinueItem(mediaId: string): string {
  return `${CONTINUE_PREFIX}${mediaId}`
}

export function focusIdForMovie(id: string): string {
  return `${MOVIE_PREFIX}${id}`
}

export function focusIdForShow(id: string): string {
  return `${SHOW_PREFIX}${id}`
}

export function focusIdForTab(tab: HomeTab): string {
  return `${TAB_PREFIX}${tab}`
}

export function initialHomePosterFocusId(
  browseTab: HomeTab,
  continueWatching: ContinueWatchingItemDto[],
  movies: MovieDto[],
  shows: ShowDto[],
): string | null {
  if (browseTab === 'movies') {
    return movies.length > 0 ? focusIdForMovie(movies[0].id) : null
  }
  if (browseTab === 'tvShows') {
    return shows.length > 0 ? focusIdForShow(shows[0].id) : null
  }
  if (browseTab !== 'home') {
    return null
  }
  if (continueWatching.length > 0) {
    return focusIdForContinueItem(continueWatching[0].mediaId)
  }
  if (movies.length > 0) {
    return focusIdForMovie(movies[0].id)
  }
  if (shows.length > 0) {
    return focusIdForShow(shows[0].id)
  }
  return null
}

export function resolveFocusedId(
  nodes: FocusRect[],
  focusedId: string,
  browseTab: HomeTab,
  continueWatching: ContinueWatchingItemDto[],
  movies: MovieDto[],
  shows: ShowDto[],
): string {
  if (nodes.some((node) => node.id === focusedId)) {
    return focusedId
  }
  const poster = initialHomePosterFocusId(
    browseTab,
    continueWatching,
    movies,
    shows,
  )
  if (poster != null) {
    return poster
  }
  return focusIdForTab(browseTab)
}