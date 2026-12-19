import type { MovieDto } from '@plix/api'
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { findNextFocus, type FocusRect } from '../../focus/spatial'
import { mapKeyCode, type RemotePlatform } from '../../keys/remoteKeys'
import { requestPlayback } from '../../playback/requestPlayback'
import {
  focusedBoxShadow,
  plixColors,
  plixFocus,
  plixSafeArea,
  plixSpacing,
} from '../../theme/tokens'
import { AuthenticatedPoster } from '../HomeScreen/AuthenticatedPoster'
import { createSecureApiClient } from '../HomeScreen/createSecureClient'
import { moviePosterRequest } from '../HomeScreen/moviePosterRequest'
import type { SecureFetchInit } from '../../platform/types'
import {
  formatMovieHeaderMeta,
  movieResumeButtonLabel,
  movieStartPositionMs,
  shouldShowMovieResume,
} from './movieDetailCopy'

type MovieDetailScreenProps = {
  movie: MovieDto
  baseUrl: string
  token: string
  secureFetch: (init: SecureFetchInit) => Promise<Response>
  onBack: () => void
}

const MOVIE_BACK_ID = 'movie-detail:back'
const MOVIE_RESUME_ID = 'movie-detail:resume'
const MOVIE_PLAY_ID = 'movie-detail:play'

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

const actionButtonBase: CSSProperties = {
  display: 'inline-block',
  marginRight: plixSpacing.md,
  marginBottom: plixSpacing.md,
  padding: '12px 20px',
  borderRadius: plixFocus.cornerRadiusPx,
  border: '2px solid transparent',
  backgroundColor: plixColors.surfaceRaised,
  color: plixColors.textPrimary,
  fontSize: 16,
  fontWeight: 600,
  cursor: 'default',
}

function remoteKeyPlatform(): RemotePlatform {
  return typeof window !== 'undefined' && window.tizen ? 'tizen' : 'browser'
}

function focusedControlStyle(focused: boolean): CSSProperties {
  if (!focused) {
    return {}
  }
  return {
    borderColor: plixFocus.ringColor,
    boxShadow: focusedBoxShadow(),
    transform: `scale(${plixFocus.scale})`,
  }
}

function buildMovieFocusRects(showResume: boolean): FocusRect[] {
  const nodes: FocusRect[] = [
    { id: MOVIE_BACK_ID, x: 0, y: 0, width: 120, height: 48 },
  ]
  let actionX = 0
  if (showResume) {
    nodes.push({
      id: MOVIE_RESUME_ID,
      x: actionX,
      y: 180,
      width: 240,
      height: 48,
    })
    actionX += 256
  }
  nodes.push({
    id: MOVIE_PLAY_ID,
    x: actionX,
    y: 180,
    width: 220,
    height: 48,
  })
  return nodes
}

export function MovieDetailScreen({
  movie,
  baseUrl,
  token,
  secureFetch,
  onBack,
}: MovieDetailScreenProps) {
  const [progressMs, setProgressMs] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const watched = false

  useEffect(() => {
    let cancelled = false
    const client = createSecureApiClient(baseUrl, token, secureFetch)
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const position = await client.getProgress(movie.id)
        if (!cancelled) {
          setProgressMs(position)
          setLoading(false)
        }
      } catch {
        if (!cancelled) {
          setError('Unable to load movie')
          setLoading(false)
        }
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [baseUrl, movie.id, secureFetch, token])

  const showResume = shouldShowMovieResume(progressMs, watched)
  const focusNodes = useMemo(
    () => buildMovieFocusRects(showResume),
    [showResume],
  )

  const defaultFocusId = showResume ? MOVIE_RESUME_ID : MOVIE_PLAY_ID
  const [focusedId, setFocusedId] = useState<string | null>(null)

  const activeFocusId =
    focusedId != null && focusNodes.some((node) => node.id === focusedId)
      ? focusedId
      : defaultFocusId

  const startPlayback = useCallback(
    (fromStart: boolean) => {
      requestPlayback({
        mediaId: movie.id,
        mediaKind: 'movie',
        title: movie.title,
        positionMs: movieStartPositionMs(progressMs, fromStart, watched),
      })
    },
    [movie.id, movie.title, progressMs, watched],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- TV remotes expose keyCode
      const mapped = mapKeyCode(remoteKeyPlatform(), event.keyCode)
      if (!mapped) {
        return
      }
      event.preventDefault()
      if (mapped.action === 'back') {
        onBack()
        return
      }
      if (mapped.action === 'enter') {
        if (activeFocusId === MOVIE_BACK_ID) {
          onBack()
          return
        }
        if (activeFocusId === MOVIE_RESUME_ID) {
          startPlayback(false)
          return
        }
        if (activeFocusId === MOVIE_PLAY_ID) {
          startPlayback(true)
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
        if (next != null) {
          setFocusedId(next)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [activeFocusId, focusNodes, onBack, startPlayback])

  const meta = formatMovieHeaderMeta(movie.year, null)
  const posterRequest = moviePosterRequest(movie.posterUrl, baseUrl, token)

  return (
    <main style={shellStyle} data-testid="movie-detail-shell">
      <button
        type="button"
        data-focus-id={MOVIE_BACK_ID}
        style={{
          ...actionButtonBase,
          ...focusedControlStyle(activeFocusId === MOVIE_BACK_ID),
        }}
        tabIndex={activeFocusId === MOVIE_BACK_ID ? 0 : -1}
        onClick={onBack}
      >
        Back
      </button>
      <div style={{ display: 'flex', flexDirection: 'row', marginTop: plixSpacing.lg }}>
        <div style={{ marginRight: plixSpacing.xl }}>
          <AuthenticatedPoster
            request={posterRequest}
            secureFetch={secureFetch}
            alt={movie.title}
            width={120}
            height={180}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <h1 style={{ margin: 0, fontSize: 32 }}>{movie.title}</h1>
          {meta.length > 0 ? (
            <p style={{ color: plixColors.textSecondary, fontSize: 20, marginTop: plixSpacing.sm }}>
              {meta}
            </p>
          ) : null}
          {error != null ? (
            <p data-testid="movie-detail-error" style={{ color: plixColors.danger }}>
              {error}
            </p>
          ) : null}
          {loading ? (
            <p data-testid="movie-detail-loading" style={{ color: plixColors.textSecondary }}>
              Loading
            </p>
          ) : null}
          <div style={{ marginTop: plixSpacing.md }}>
            {showResume && progressMs != null ? (
              <button
                type="button"
                data-focus-id={MOVIE_RESUME_ID}
                style={{
                  ...actionButtonBase,
                  ...focusedControlStyle(activeFocusId === MOVIE_RESUME_ID),
                }}
                tabIndex={activeFocusId === MOVIE_RESUME_ID ? 0 : -1}
                onClick={() => {
                  startPlayback(false)
                }}
              >
                {movieResumeButtonLabel(progressMs)}
              </button>
            ) : null}
            <button
              type="button"
              data-focus-id={MOVIE_PLAY_ID}
              style={{
                ...actionButtonBase,
                ...focusedControlStyle(activeFocusId === MOVIE_PLAY_ID),
              }}
              tabIndex={activeFocusId === MOVIE_PLAY_ID ? 0 : -1}
              onClick={() => {
                startPlayback(true)
              }}
            >
              Play from start
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}