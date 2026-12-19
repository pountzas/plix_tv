import type { ContinueWatchingItemDto, MovieDto, ShowDto } from '@plix/api'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { findNextFocus } from '../../focus/spatial'
import { mapKeyCode, type RemotePlatform } from '../../keys/remoteKeys'
import type { SecureFetchInit } from '../../platform/types'
import { plixColors, plixSafeArea } from '../../theme/tokens'
import { HomeTopTabs } from './HomeTopTabs'
import { MediaRow, type MediaRowItem } from './MediaRow'
import { PosterGrid } from './PosterGrid'
import {
  continueWatchingCardSubtitle,
  continueWatchingCardTitle,
  progressFraction,
  showsSeasonLabel,
} from './homeCopy'
import {
  focusIdForContinueItem,
  focusIdForMovie,
  focusIdForShow,
  focusIdForTab,
  initialHomePosterFocusId,
  resolveFocusedId,
} from './homeFocus'
import { buildHomeFocusRects, parsePosterFocusId } from './homeFocusNodes'
import { navigationTargetForContinue, type HomeNavigationTarget } from './homeNavigation'
import { moviePosterRequest } from './moviePosterRequest'
import { homeTabLabel, type HomeTab } from './homeTab'

export type HomeScreenProps = {
  browseTab: HomeTab
  onBrowseTabChange: (tab: HomeTab) => void
  movies: MovieDto[]
  shows: ShowDto[]
  continueWatching: ContinueWatchingItemDto[]
  baseUrl: string
  token: string
  secureFetch: (init: SecureFetchInit) => Promise<Response>
  statusMessage?: string | null
  onNavigate: (target: HomeNavigationTarget) => void
}

const shellStyle: CSSProperties = {
  width: 1920,
  height: 1080,
  boxSizing: 'border-box',
  padding: `${plixSafeArea.vertical}px ${plixSafeArea.horizontal}px`,
  backgroundColor: plixColors.background,
  color: plixColors.textPrimary,
  fontFamily: 'system-ui, sans-serif',
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
}

const scrollAreaStyle: CSSProperties = {
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
  overflowX: 'hidden',
}

function remoteKeyPlatform(): RemotePlatform {
  return typeof window !== 'undefined' && window.tizen ? 'tizen' : 'browser'
}

function pickInitialFocusId(
  browseTab: HomeTab,
  continueWatching: ContinueWatchingItemDto[],
  movies: MovieDto[],
  shows: ShowDto[],
): string {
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

export function HomeScreen({
  browseTab,
  onBrowseTabChange,
  movies,
  shows,
  continueWatching,
  baseUrl,
  token,
  secureFetch,
  statusMessage,
  onNavigate,
}: HomeScreenProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const movieYearById = useMemo(
    () => Object.fromEntries(movies.map((movie) => [movie.id, movie.year])),
    [movies],
  )

  const focusNodes = useMemo(
    () =>
      buildHomeFocusRects({
        browseTab,
        continueWatching,
        movies,
        shows,
      }),
    [browseTab, continueWatching, movies, shows],
  )

  const [focusedId, setFocusedId] = useState(() =>
    pickInitialFocusId(browseTab, continueWatching, movies, shows),
  )

  const activeFocusId = useMemo(
    () =>
      resolveFocusedId(
        focusNodes,
        focusedId,
        browseTab,
        continueWatching,
        movies,
        shows,
      ),
    [focusNodes, focusedId, browseTab, continueWatching, movies, shows],
  )

  useEffect(() => {
    const root = scrollRef.current
    if (root == null) {
      return
    }
    const selector = `[data-focus-id="${CSS.escape(activeFocusId)}"]`
    const focusedEl = root.querySelector(selector)
    if (focusedEl instanceof HTMLElement) {
      focusedEl.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [activeFocusId])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- TV remotes expose keyCode
      const mapped = mapKeyCode(remoteKeyPlatform(), event.keyCode)
      if (!mapped) {
        return
      }
      event.preventDefault()
      if (mapped.action === 'enter') {
        if (activeFocusId.startsWith('tab:')) {
          const tab = activeFocusId.slice('tab:'.length) as HomeTab
          onBrowseTabChange(tab)
          if (tab === 'settings') {
            onNavigate({ kind: 'settings' })
          }
          return
        }
        const poster = parsePosterFocusId(activeFocusId)
        if (poster == null) {
          return
        }
        if (poster.kind === 'movie') {
          onNavigate({ kind: 'playMovie', movieId: poster.id })
          return
        }
        if (poster.kind === 'show') {
          onNavigate({ kind: 'showDetail', showId: poster.id })
          return
        }
        const item = continueWatching.find((entry) => entry.mediaId === poster.id)
        if (item != null) {
          onNavigate(navigationTargetForContinue(item))
        }
        return
      }
      if (
        mapped.action === 'left' ||
        mapped.action === 'right' ||
        mapped.action === 'up' ||
        mapped.action === 'down'
      ) {
        const next = findNextFocus(focusNodes, activeFocusId, mapped.action)
        if (next) {
          setFocusedId(next)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [
    activeFocusId,
    continueWatching,
    focusNodes,
    onBrowseTabChange,
    onNavigate,
  ])

  const handleSelectTab = (tab: HomeTab) => {
    onBrowseTabChange(tab)
    setFocusedId(focusIdForTab(tab))
    if (tab === 'settings') {
      onNavigate({ kind: 'settings' })
    }
  }

  const posterFor = (posterUrl: string | null | undefined) =>
    moviePosterRequest(posterUrl, baseUrl, token)

  const movieItems = (list: MovieDto[]): MediaRowItem[] =>
    list.map((movie) => ({
      focusId: focusIdForMovie(movie.id),
      title: movie.title,
      subtitle: movie.year != null ? String(movie.year) : undefined,
      posterRequest: posterFor(movie.posterUrl),
      onActivate: () => {
        onNavigate({ kind: 'playMovie', movieId: movie.id })
      },
    }))

  const showItems = (list: ShowDto[]): MediaRowItem[] =>
    list.map((show) => ({
      focusId: focusIdForShow(show.id),
      title: show.title,
      subtitle: showsSeasonLabel(show.seasonCount),
      posterRequest: posterFor(show.posterUrl),
      onActivate: () => {
        onNavigate({ kind: 'showDetail', showId: show.id })
      },
    }))

  const continueItems: MediaRowItem[] = continueWatching.map((item) => ({
    focusId: focusIdForContinueItem(item.mediaId),
    title: continueWatchingCardTitle(item),
    subtitle: continueWatchingCardSubtitle(item, movieYearById),
    posterRequest: posterFor(item.posterUrl),
    progressFraction: progressFraction(item.positionMs, item.durationMs ?? null),
    onActivate: () => {
      onNavigate(navigationTargetForContinue(item))
    },
  }))

  const emptyLibrary =
    browseTab === 'home' &&
    movies.length === 0 &&
    shows.length === 0 &&
    continueWatching.length === 0

  return (
    <main style={shellStyle} data-testid="web-tv-home-shell">
      <HomeTopTabs
        selectedTab={browseTab}
        focusedId={activeFocusId}
        onSelectTab={handleSelectTab}
      />
      {statusMessage != null && statusMessage.length > 0 ? (
        <p data-testid="home-status" style={{ color: plixColors.danger, marginTop: 0 }}>
          {statusMessage}
        </p>
      ) : null}
      <div ref={scrollRef} style={scrollAreaStyle} data-testid="home-scroll-area">
        {browseTab === 'home' ? (
          <div data-testid="home-browse-panel">
            {emptyLibrary ? (
              <p data-testid="home-empty" style={{ fontSize: 22 }}>
                No movies or shows in library
              </p>
            ) : null}
            <MediaRow
              title="Continue watching"
              items={continueItems}
              focusedId={activeFocusId}
              secureFetch={secureFetch}
            />
            <MediaRow
              title={`Movies · ${movies.length}`}
              items={movieItems(movies)}
              focusedId={activeFocusId}
              secureFetch={secureFetch}
            />
            <MediaRow
              title={`TV Shows · ${shows.length}`}
              items={showItems(shows)}
              focusedId={activeFocusId}
              secureFetch={secureFetch}
            />
          </div>
        ) : null}
        {browseTab === 'movies' ? (
          <PosterGrid
            title={`Movies · ${movies.length}`}
            items={movieItems(movies)}
            focusedId={activeFocusId}
            secureFetch={secureFetch}
            emptyMessage="No movies in library"
          />
        ) : null}
        {browseTab === 'tvShows' ? (
          <PosterGrid
            title={`TV Shows · ${shows.length}`}
            items={showItems(shows)}
            focusedId={activeFocusId}
            secureFetch={secureFetch}
            emptyMessage="No TV shows in library"
          />
        ) : null}
        {browseTab === 'settings' ? (
          <p data-testid="home-settings-hint" style={{ fontSize: 20 }}>
            {homeTabLabel('settings')} opens in a later screen; navigation hook is wired.
          </p>
        ) : null}
      </div>
    </main>
  )
}