import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { detectCapabilities } from './capabilities/detect'
import { FocusableTile } from './components/FocusableTile'
import { findNextFocus, type FocusRect } from './focus/spatial'
import { mapKeyCode as mapRemoteKey, type RemotePlatform } from './keys/remoteKeys'
import { createBrowserPlatform } from './platform/browserPlatform'
import type { PlixPlatform } from './platform/types'
import { type AppRoute, homeNavigationResult } from './appNavigation'
import { requestPlayback } from './playback/requestPlayback'
import { HomeScreen, usePairedHomeScreen } from './screens/HomeScreen'
import type { HomeNavigationTarget } from './screens/HomeScreen/homeNavigation'
import { MovieDetailScreen } from './screens/MovieDetail'
import { ShowDetailScreen } from './screens/ShowDetail'
import { plixColors, plixSafeArea } from './theme/tokens'
import './app.css'

const TILES = [
  { id: 'home', label: 'Home (placeholder)' },
  { id: 'settings', label: 'Settings (placeholder)' },
] as const

const shellStyle: CSSProperties = {
  width: 1920,
  height: 1080,
  boxSizing: 'border-box',
  padding: `${plixSafeArea.vertical}px ${plixSafeArea.horizontal}px`,
  backgroundColor: plixColors.background,
  color: plixColors.textPrimary,
  fontFamily: 'system-ui, sans-serif',
  overflow: 'hidden',
}

function resolvePlatform(): PlixPlatform {
  if (typeof window !== 'undefined' && window.__PLIX_PLATFORM__) {
    return window.__PLIX_PLATFORM__
  }
  return createBrowserPlatform()
}

function remoteKeyPlatform(): RemotePlatform {
  return typeof window !== 'undefined' && window.tizen ? 'tizen' : 'browser'
}

function UnpairedPlaceholderShell() {
  const platform = useMemo(() => resolvePlatform(), [])
  const [focusedId, setFocusedId] = useState<string>(TILES[0].id)
  const [activatedId, setActivatedId] = useState<string | null>(null)

  const codecSummary = useMemo(() => {
    const video = document.createElement('video')
    const caps = detectCapabilities({
      canPlayType: video.canPlayType.bind(video),
    })
    return `${caps.video.join(', ')} / ${caps.audio.join(', ')}`
  }, [])

  const status =
    activatedId === null
      ? `Codecs: ${codecSummary} @ ${platform.getDeviceName() ?? 'Living room TV'}`
      : `Activated ${activatedId}`

  useEffect(() => {
    platform.registerPlatformKeys()
  }, [platform])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // TV platforms expose legacy keyCode; browser tests use the same map.
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- web TV remote APIs
      const mapped = mapRemoteKey(remoteKeyPlatform(), event.keyCode)
      if (!mapped) {
        return
      }
      event.preventDefault()
      if (mapped.action === 'enter') {
        setActivatedId(focusedId)
        return
      }
      if (mapped.action === 'digit') {
        return
      }
      if (
        mapped.action === 'left' ||
        mapped.action === 'right' ||
        mapped.action === 'up' ||
        mapped.action === 'down'
      ) {
        const nodes: FocusRect[] = TILES.map((tile, index) => ({
          id: tile.id,
          x: index * 320,
          y: 0,
          width: 280,
          height: 80,
        }))
        const next = findNextFocus(nodes, focusedId, mapped.action)
        if (next) {
          setFocusedId(next)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [focusedId])

  return (
    <main style={shellStyle} data-testid="web-tv-shell">
      <h1 style={{ marginTop: 0 }}>Plix Web TV</h1>
      <p data-testid="web-tv-status">{status}</p>
      <div>
        {TILES.map((tile) => (
          <FocusableTile
            key={tile.id}
            id={tile.id}
            label={tile.label}
            focused={tile.id === focusedId}
            onActivate={() => {
              setActivatedId(tile.id)
            }}
          />
        ))}
      </div>
    </main>
  )
}

export default function App() {
  const platform = useMemo(() => resolvePlatform(), [])
  const pairedHome = usePairedHomeScreen(platform)
  const [route, setRoute] = useState<AppRoute>({ screen: 'home' })

  useEffect(() => {
    platform.registerPlatformKeys()
  }, [platform])

  const handleHomeNavigate = useCallback((target: HomeNavigationTarget) => {
    const result = homeNavigationResult(target)
    if (result.type === 'route') {
      setRoute(result.route)
      return
    }
    if (result.type === 'playback') {
      requestPlayback({
        mediaId: result.mediaId,
        mediaKind: result.mediaKind,
        positionMs: 0,
      })
      return
    }
  }, [])

  const handleBackToHome = useCallback(() => {
    setRoute({ screen: 'home' })
  }, [])

  if (pairedHome != null) {
    if (route.screen === 'showDetail') {
      return (
        <ShowDetailScreen
          key={route.showId}
          showId={route.showId}
          baseUrl={pairedHome.baseUrl}
          token={pairedHome.token}
          secureFetch={pairedHome.secureFetch}
          onBack={handleBackToHome}
        />
      )
    }
    if (route.screen === 'movieDetail') {
      const movie = pairedHome.movies.find((entry) => entry.id === route.movieId)
      if (movie == null) {
        return (
          <main style={shellStyle} data-testid="movie-detail-missing">
            <p>Movie not found</p>
            <button type="button" onClick={handleBackToHome}>
              Back
            </button>
          </main>
        )
      }
      return (
        <MovieDetailScreen
          key={movie.id}
          movie={movie}
          baseUrl={pairedHome.baseUrl}
          token={pairedHome.token}
          secureFetch={pairedHome.secureFetch}
          onBack={handleBackToHome}
        />
      )
    }
    return (
      <HomeScreen
        browseTab={pairedHome.browseTab}
        onBrowseTabChange={pairedHome.setBrowseTab}
        movies={pairedHome.movies}
        shows={pairedHome.shows}
        continueWatching={pairedHome.continueWatching}
        baseUrl={pairedHome.baseUrl}
        token={pairedHome.token}
        secureFetch={pairedHome.secureFetch}
        statusMessage={pairedHome.statusMessage}
        onNavigate={handleHomeNavigate}
      />
    )
  }

  return <UnpairedPlaceholderShell />
}