import type { EpisodeDto } from '@plix/api'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { findNextFocus } from '../../focus/spatial'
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
import { moviePosterRequest } from '../HomeScreen/moviePosterRequest'
import type { SecureFetchInit } from '../../platform/types'
import {
  episodeProgressTag,
  episodeRowTitle,
  episodeStartPositionMs,
  episodesForSeason,
  findEpisodeById,
  firstEpisode,
  formatShowMeta,
  resumeButtonLabel,
  seasonNumbersFromShow,
  seasonSummaryFor,
  seasonTabLabel,
} from './showDetailCopy'
import {
  SHOW_DETAIL_BACK_FOCUS_ID,
  SHOW_DETAIL_PLAY_START_FOCUS_ID,
  SHOW_DETAIL_RESUME_FOCUS_ID,
  buildShowDetailFocusRects,
  focusIdForEpisode,
  focusIdForSeasonTab,
  initialShowDetailFocusId,
} from './showDetailFocus'
import { useShowDetailData } from './useShowDetailData'

type ShowDetailScreenProps = {
  showId: string
  baseUrl: string
  token: string
  secureFetch: (init: SecureFetchInit) => Promise<Response>
  onBack: () => void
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

const scrollStyle: CSSProperties = {
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
  overflowX: 'hidden',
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

const tabBase: CSSProperties = {
  display: 'inline-block',
  minWidth: 132,
  marginRight: plixSpacing.md,
  marginBottom: plixSpacing.md,
  padding: '10px 16px',
  borderRadius: plixFocus.cornerRadiusPx,
  border: '2px solid transparent',
  backgroundColor: plixColors.surfaceRaised,
  color: plixColors.textSecondary,
  fontSize: 15,
  fontWeight: 600,
  whiteSpace: 'pre-line',
  cursor: 'default',
}

const episodeRowBase: CSSProperties = {
  display: 'flex',
  flexDirection: 'row',
  alignItems: 'center',
  marginBottom: plixSpacing.sm,
  padding: '12px 16px',
  borderRadius: plixFocus.cornerRadiusPx,
  border: '2px solid transparent',
  backgroundColor: plixColors.surface,
  fontSize: 17,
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

function playEpisode(episode: EpisodeDto, fromStart: boolean): void {
  requestPlayback({
    mediaId: episode.id,
    mediaKind: 'episode',
    title: episodeRowTitle(episode),
    positionMs: episodeStartPositionMs(episode, fromStart),
  })
}

export function ShowDetailScreen({
  showId,
  baseUrl,
  token,
  secureFetch,
  onBack,
}: ShowDetailScreenProps) {
  const { detail, episodes, loading, error } = useShowDetailData(
    showId,
    baseUrl,
    token,
    secureFetch,
  )

  const seasonNumbers = useMemo(
    () => seasonNumbersFromShow(detail?.seasons ?? [], episodes),
    [detail?.seasons, episodes],
  )

  const [selectedSeason, setSelectedSeason] = useState(1)
  const activeSeason =
    seasonNumbers.length === 0
      ? selectedSeason
      : seasonNumbers.includes(selectedSeason)
        ? selectedSeason
        : seasonNumbers[0]

  const resumeEpisode = useMemo(
    () => findEpisodeById(episodes, detail?.resumeEpisodeId ?? null),
    [detail?.resumeEpisodeId, episodes],
  )
  const startEpisode = useMemo(() => firstEpisode(episodes), [episodes])

  const visibleEpisodes = useMemo(
    () =>
      episodesForSeason(episodes, activeSeason).filter(
        (episode) => !episode.missing,
      ),
    [activeSeason, episodes],
  )

  const episodeFocusIds = useMemo(
    () => visibleEpisodes.map((episode) => focusIdForEpisode(episode.id)),
    [visibleEpisodes],
  )

  const focusLayout = useMemo(
    () => ({
      seasonNumbers,
      episodeFocusIds,
      hasResume: resumeEpisode != null,
      hasPlayFromStart: startEpisode != null,
    }),
    [episodeFocusIds, resumeEpisode, seasonNumbers, startEpisode],
  )

  const focusNodes = useMemo(
    () => buildShowDetailFocusRects(focusLayout),
    [focusLayout],
  )

  const [focusedId, setFocusedId] = useState<string | null>(null)
  const episodeListRef = useRef<HTMLDivElement>(null)

  const defaultFocusId = initialShowDetailFocusId(focusLayout)
  const activeFocusId =
    focusedId != null && focusNodes.some((node) => node.id === focusedId)
      ? focusedId
      : defaultFocusId

  useEffect(() => {
    if (!activeFocusId.startsWith('show-detail:episode:')) {
      return
    }
    const root = episodeListRef.current
    if (root == null) {
      return
    }
    const selector = `[data-focus-id="${CSS.escape(activeFocusId)}"]`
    const focusedEl = root.querySelector(selector)
    if (focusedEl instanceof HTMLElement) {
      focusedEl.scrollIntoView(false)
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
      if (mapped.action === 'back') {
        onBack()
        return
      }
      if (mapped.action === 'enter') {
        if (activeFocusId === SHOW_DETAIL_BACK_FOCUS_ID) {
          onBack()
          return
        }
        if (activeFocusId === SHOW_DETAIL_RESUME_FOCUS_ID && resumeEpisode != null) {
          playEpisode(resumeEpisode, false)
          return
        }
        if (activeFocusId === SHOW_DETAIL_PLAY_START_FOCUS_ID && startEpisode != null) {
          playEpisode(startEpisode, true)
          return
        }
        const seasonMatch = /^show-detail:season:(\d+)$/.exec(activeFocusId)
        if (seasonMatch != null) {
          setSelectedSeason(Number(seasonMatch[1]))
          return
        }
        const episodeMatch = /^show-detail:episode:(.+)$/.exec(activeFocusId)
        if (episodeMatch != null) {
          const episode = visibleEpisodes.find((row) => row.id === episodeMatch[1])
          if (episode != null) {
            playEpisode(episode, false)
          }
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
  }, [
    activeFocusId,
    focusNodes,
    onBack,
    resumeEpisode,
    startEpisode,
    visibleEpisodes,
  ])

  const title = detail?.title ?? 'Show'
  const seasonCount = detail?.seasons.length ?? seasonNumbers.length
  const episodeCount = episodes.filter((episode) => !episode.missing).length
  const meta = formatShowMeta(
    seasonCount,
    episodeCount,
    detail?.expectedEpisodeCount ?? episodeCount,
  )

  const posterRequest = moviePosterRequest(detail?.posterUrl, baseUrl, token)

  return (
    <main style={shellStyle} data-testid="show-detail-shell">
      <button
        type="button"
        data-focus-id={SHOW_DETAIL_BACK_FOCUS_ID}
        style={{
          ...actionButtonBase,
          ...focusedControlStyle(activeFocusId === SHOW_DETAIL_BACK_FOCUS_ID),
        }}
        tabIndex={activeFocusId === SHOW_DETAIL_BACK_FOCUS_ID ? 0 : -1}
        onClick={onBack}
      >
        Back
      </button>
      <div style={{ display: 'flex', flexDirection: 'row', marginBottom: plixSpacing.lg }}>
        <div style={{ marginRight: plixSpacing.xl }}>
          <AuthenticatedPoster
            request={posterRequest}
            secureFetch={secureFetch}
            alt={title}
            width={120}
            height={180}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <h1 style={{ margin: 0, fontSize: 32 }}>{title}</h1>
          {meta.length > 0 ? (
            <p style={{ color: plixColors.textSecondary, fontSize: 20, marginTop: plixSpacing.sm }}>
              {meta}
            </p>
          ) : null}
          {error != null ? (
            <p data-testid="show-detail-error" style={{ color: plixColors.danger }}>
              {error}
            </p>
          ) : null}
          {loading ? (
            <p data-testid="show-detail-loading" style={{ color: plixColors.textSecondary }}>
              Loading episodes
            </p>
          ) : null}
          <div style={{ marginTop: plixSpacing.md }}>
            {resumeEpisode != null ? (
              <button
                type="button"
                data-focus-id={SHOW_DETAIL_RESUME_FOCUS_ID}
                style={{
                  ...actionButtonBase,
                  ...focusedControlStyle(
                    activeFocusId === SHOW_DETAIL_RESUME_FOCUS_ID,
                  ),
                }}
                tabIndex={activeFocusId === SHOW_DETAIL_RESUME_FOCUS_ID ? 0 : -1}
                onClick={() => {
                  playEpisode(resumeEpisode, false)
                }}
              >
                {resumeButtonLabel(resumeEpisode)}
              </button>
            ) : null}
            {startEpisode != null ? (
              <button
                type="button"
                data-focus-id={SHOW_DETAIL_PLAY_START_FOCUS_ID}
                style={{
                  ...actionButtonBase,
                  ...focusedControlStyle(
                    activeFocusId === SHOW_DETAIL_PLAY_START_FOCUS_ID,
                  ),
                }}
                tabIndex={activeFocusId === SHOW_DETAIL_PLAY_START_FOCUS_ID ? 0 : -1}
                onClick={() => {
                  playEpisode(startEpisode, true)
                }}
              >
                Play from start
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <div data-testid="show-detail-season-tabs">
        {seasonNumbers.map((seasonNumber) => {
          const id = focusIdForSeasonTab(seasonNumber)
          const selected = seasonNumber === activeSeason
          return (
            <button
              key={seasonNumber}
              type="button"
              data-focus-id={id}
              style={{
                ...tabBase,
                backgroundColor: selected
                  ? plixColors.accentStrong
                  : plixColors.surfaceRaised,
                color: selected ? plixColors.textPrimary : plixColors.textSecondary,
                ...focusedControlStyle(activeFocusId === id),
              }}
              tabIndex={activeFocusId === id ? 0 : -1}
              onClick={() => {
                setSelectedSeason(seasonNumber)
              }}
            >
              {seasonTabLabel(
                seasonNumber,
                seasonSummaryFor(detail?.seasons ?? [], seasonNumber),
              )}
            </button>
          )
        })}
      </div>
      <div
        ref={episodeListRef}
        style={scrollStyle}
        data-testid="show-detail-episode-list"
      >
        {visibleEpisodes.map((episode) => {
          const id = focusIdForEpisode(episode.id)
          const tag = episodeProgressTag(episode)
          return (
            <button
              key={episode.id}
              type="button"
              data-focus-id={id}
              style={{
                ...episodeRowBase,
                width: '100%',
                textAlign: 'left',
                ...focusedControlStyle(activeFocusId === id),
              }}
              tabIndex={activeFocusId === id ? 0 : -1}
              onClick={() => {
                playEpisode(episode, false)
              }}
            >
              <span style={{ flex: 1 }}>{episodeRowTitle(episode)}</span>
              {tag != null ? (
                <span style={{ color: plixColors.textMuted, marginLeft: plixSpacing.md }}>
                  {tag}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </main>
  )
}