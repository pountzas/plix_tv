import type { ContinueWatchingItemDto, MovieDto, ShowDto } from '@plix/api'
import type { FocusRect } from '../../focus/spatial'
import { focusIdForTab } from './homeFocus'
import {
  HOME_CONTENT_TOP,
  HOME_GRID_COLUMNS,
  HOME_GRID_STEP_X,
  HOME_GRID_STEP_Y,
  HOME_POSTER_HEIGHT,
  HOME_POSTER_STEP_X,
  HOME_POSTER_STEP_Y,
  HOME_POSTER_WIDTH,
  HOME_ROW_TITLE_HEIGHT,
  HOME_TAB_HEIGHT,
  HOME_TAB_MIN_WIDTH,
} from './homeLayout'
import { HOME_TABS, type HomeTab } from './homeTab'

export type HomeFocusInput = {
  browseTab: HomeTab
  continueWatching: ContinueWatchingItemDto[]
  movies: MovieDto[]
  shows: ShowDto[]
}

function tabRects(): FocusRect[] {
  return HOME_TABS.map((tab, index) => ({
    id: focusIdForTab(tab),
    x: index * (HOME_TAB_MIN_WIDTH + 12),
    y: 0,
    width: HOME_TAB_MIN_WIDTH,
    height: HOME_TAB_HEIGHT,
  }))
}

function posterRowRects(
  ids: string[],
  rowIndex: number,
  idPrefix: 'poster:cw:' | 'poster:movie:' | 'poster:show:',
): FocusRect[] {
  const y =
    HOME_CONTENT_TOP +
    rowIndex * HOME_POSTER_STEP_Y +
    HOME_ROW_TITLE_HEIGHT
  return ids.map((id, index) => ({
    id: `${idPrefix}${id}`,
    x: index * HOME_POSTER_STEP_X,
    y,
    width: HOME_POSTER_WIDTH,
    height: HOME_POSTER_HEIGHT,
  }))
}

function gridRects(ids: string[], idPrefix: 'poster:movie:' | 'poster:show:'): FocusRect[] {
  return ids.map((id, index) => {
    const col = index % HOME_GRID_COLUMNS
    const row = Math.floor(index / HOME_GRID_COLUMNS)
    return {
      id: `${idPrefix}${id}`,
      x: col * HOME_GRID_STEP_X,
      y: HOME_CONTENT_TOP + row * HOME_GRID_STEP_Y,
      width: HOME_POSTER_WIDTH,
      height: HOME_POSTER_HEIGHT,
    }
  })
}

export function buildHomeFocusRects(input: HomeFocusInput): FocusRect[] {
  const tabs = tabRects()
  if (input.browseTab === 'settings') {
    return tabs
  }
  if (input.browseTab === 'movies') {
    return [
      ...tabs,
      ...gridRects(
        input.movies.map((m) => m.id),
        'poster:movie:',
      ),
    ]
  }
  if (input.browseTab === 'tvShows') {
    return [
      ...tabs,
      ...gridRects(
        input.shows.map((s) => s.id),
        'poster:show:',
      ),
    ]
  }

  const rows: FocusRect[] = []
  let rowIndex = 0
  if (input.continueWatching.length > 0) {
    rows.push(
      ...posterRowRects(
        input.continueWatching.map((item) => item.mediaId),
        rowIndex,
        'poster:cw:',
      ),
    )
    rowIndex += 1
  }
  if (input.movies.length > 0) {
    rows.push(
      ...posterRowRects(
        input.movies.map((m) => m.id),
        rowIndex,
        'poster:movie:',
      ),
    )
    rowIndex += 1
  }
  if (input.shows.length > 0) {
    rows.push(
      ...posterRowRects(
        input.shows.map((s) => s.id),
        rowIndex,
        'poster:show:',
      ),
    )
  }
  return [...tabs, ...rows]
}

export function parsePosterFocusId(
  focusId: string,
): { kind: 'continue' | 'movie' | 'show'; id: string } | null {
  if (focusId.startsWith('poster:cw:')) {
    return { kind: 'continue', id: focusId.slice('poster:cw:'.length) }
  }
  if (focusId.startsWith('poster:movie:')) {
    return { kind: 'movie', id: focusId.slice('poster:movie:'.length) }
  }
  if (focusId.startsWith('poster:show:')) {
    return { kind: 'show', id: focusId.slice('poster:show:'.length) }
  }
  return null
}

export function findItemIdsForRow(
  input: HomeFocusInput,
  rowIndex: number,
): string[] {
  let cursor = 0
  if (input.browseTab !== 'home') {
    return []
  }
  if (input.continueWatching.length > 0) {
    if (cursor === rowIndex) {
      return input.continueWatching.map((i) => i.mediaId)
    }
    cursor += 1
  }
  if (input.movies.length > 0) {
    if (cursor === rowIndex) {
      return input.movies.map((m) => m.id)
    }
    cursor += 1
  }
  if (input.shows.length > 0) {
    if (cursor === rowIndex) {
      return input.shows.map((s) => s.id)
    }
  }
  return []
}