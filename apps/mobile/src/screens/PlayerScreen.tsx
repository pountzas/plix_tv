import { useQuery } from '@tanstack/react-query'
import { useVideoPlayer, VideoView, type VideoView as VideoViewType } from 'expo-video'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { StateView } from '../components/StateView'
import { createClient } from '../api/client'
import type { MediaKindDto, PlaybackSessionResponse } from '../api/types'
import { castFromPlayerPosition } from '../player/castFromPlayer'
import {
  loadPairing,
  loadSelectedTv,
  type KeyValueStore,
  type StoredPairing,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { createEffectAliveToken } from '../lib/effectAlive'
import {
  describePlaybackError,
  type DescribedPlaybackError,
} from '../player/describePlaybackError'
import {
  PlaybackUnavailableError,
  startLocalPlayback,
} from '../player/createPlayback'
import { applyPlaybackTrackPreferences } from '../player/applyPlaybackTrackPreferences'
import { createExpoVideoPlayer } from '../player/ExpoVideoPlayer'
import { loadPlaybackPreferences, type PlaybackPreferences } from '../player/playbackPreferences'
import { PlayerControls } from '../player/PlayerControls'
import {
  audioTrackPickerOptions,
  findAudioTrackByKey,
  findSubtitleTrackByKey,
  playerTrackButtonLabels,
  subtitleTrackPickerOptions,
} from '../player/playerTrackPickers'
import type { PlayerAudioTrack, PlayerSubtitleTrack } from '../player/playerTracks'
import { TrackPickerSheet } from '../player/TrackPickerSheet'
import { SEEK_STEP_MS, seekByDeltaMs } from '../player/playerSeek'
import { wireProgressOnPause } from '../player/progressOnPause'
import { resolveResumePositionMs } from '../player/resumePlayback'
import { colors, fonts, typography } from '../theme/tokens'
import {
  isPlayerLoadTimedOut,
  showPlayerLoadOverlay,
  type ExpoVideoLoadStatus,
} from './playerLoadOverlay'
import { isLikelyNetworkError } from './libraryState'

type TvHandoff = {
  sessionId: string
  tvName: string
}

type PlayerScreenProps = {
  mediaId: string
  progressMediaId?: string
  mediaKind: MediaKindDto
  title: string
  startPositionMs?: number
  onBack: () => void
  onNeedPair: () => void
  onPlayOnTvHandoff: (
    mediaId: string,
    mediaKind: MediaKindDto,
    handoff: TvHandoff,
  ) => void
  store?: KeyValueStore
}

export function PlayerScreen({
  mediaId,
  progressMediaId: progressMediaIdProp,
  mediaKind,
  title,
  startPositionMs,
  onBack,
  onNeedPair,
  onPlayOnTvHandoff,
  store,
}: PlayerScreenProps) {
  const progressMediaId = progressMediaIdProp ?? mediaId
  const [pairing, setPairing] = useState<StoredPairing | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [playbackErrorView, setPlaybackErrorView] = useState<DescribedPlaybackError | null>(
    null,
  )
  const [sessionPreparing, setSessionPreparing] = useState(false)
  const [playerStatus, setPlayerStatus] = useState<ExpoVideoLoadStatus>('idle')
  const [playbackSession, setPlaybackSession] = useState<PlaybackSessionResponse | null>(
    null,
  )
  const [elapsedMs, setElapsedMs] = useState(0)
  const [durationMs, setDurationMs] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [castBusy, setCastBusy] = useState(false)
  const [playbackAttempt, setPlaybackAttempt] = useState(0)
  const [loadElapsedMs, setLoadElapsedMs] = useState(0)
  const [playbackPreferences, setPlaybackPreferences] = useState<PlaybackPreferences | null>(
    null,
  )
  const [audioTracks, setAudioTracks] = useState<PlayerAudioTrack[]>([])
  const [subtitleTracks, setSubtitleTracks] = useState<PlayerSubtitleTrack[]>([])
  const [selectedAudioTrack, setSelectedAudioTrack] = useState<PlayerAudioTrack | null>(null)
  const [selectedSubtitleTrack, setSelectedSubtitleTrack] = useState<PlayerSubtitleTrack | null>(
    null,
  )
  const [openTrackPicker, setOpenTrackPicker] = useState<'audio' | 'subtitle' | null>(null)
  const localSessionRef = useRef<string | null>(null)
  const loadStartedAtRef = useRef<number | null>(null)
  const trackDefaultsAppliedRef = useRef(false)

  const videoRef = useRef<VideoViewType>(null)
  const videoPlayer = useVideoPlayer(null, (player) => {
    player.timeUpdateEventInterval = 0.5
  })
  const serverInfoQuery = useQuery({
    queryKey: ['serverInfo', pairing?.baseUrl, pairing?.token],
    enabled: pairing !== undefined,
    queryFn: async () => {
      if (pairing === undefined) {
        throw new Error('unpaired')
      }
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
        certSha256: pairing.certSha256,
      })
      return client.getServerInfo()
    },
  })
  const serverName = serverInfoQuery.data?.name ?? 'your PC'

  const mediaPlayer = useMemo(
    () =>
      createExpoVideoPlayer(videoPlayer, {
        authToken: pairing?.token ?? null,
        certSha256: pairing?.certSha256 ?? null,
        baseUrl: pairing?.baseUrl ?? null,
      }),
    [pairing?.baseUrl, pairing?.certSha256, pairing?.token, videoPlayer],
  )

  useEffect(() => {
    const alive = createEffectAliveToken()
    void (async () => {
      const loaded = await loadPairing(store ?? createSecureStoreAdapter())
      if (!alive.isAlive()) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      setPairing(loaded)
      const prefs = await loadPlaybackPreferences(store ?? createSecureStoreAdapter())
      if (alive.isAlive()) {
        setPlaybackPreferences(prefs)
      }
    })()
    return () => {
      alive.dispose()
    }
  }, [onNeedPair, store])

  const refreshTracksFromPlayer = useCallback(() => {
    if (
      playbackPreferences !== null &&
      !trackDefaultsAppliedRef.current &&
      mediaPlayer.getAvailableAudioTracks().length > 0
    ) {
      applyPlaybackTrackPreferences(mediaPlayer, playbackPreferences)
      trackDefaultsAppliedRef.current = true
    }
    setAudioTracks(mediaPlayer.getAvailableAudioTracks())
    setSubtitleTracks(mediaPlayer.getAvailableSubtitleTracks())
    setSelectedAudioTrack(mediaPlayer.getSelectedAudioTrack())
    setSelectedSubtitleTrack(mediaPlayer.getSelectedSubtitleTrack())
  }, [mediaPlayer, playbackPreferences])

  useEffect(() => {
    trackDefaultsAppliedRef.current = false
  }, [playbackAttempt, mediaId])

  useEffect(() => {
    return mediaPlayer.addTrackChangeListener(() => {
      refreshTracksFromPlayer()
    })
  }, [mediaPlayer, refreshTracksFromPlayer, playbackAttempt])

  useEffect(() => {
    if (pairing === undefined) {
      return
    }

    localSessionRef.current = null
    const alive = createEffectAliveToken()
    const client = createClient({
      baseUrl: pairing.baseUrl,
      token: pairing.token,
      certSha256: pairing.certSha256,
    })
    const onPause = wireProgressOnPause({
      client,
      player: mediaPlayer,
      mediaId: progressMediaId,
    })

    const playingSubscription = videoPlayer.addListener(
      'playingChange',
      ({ isPlaying, oldIsPlaying }) => {
        setPlaying(isPlaying)
        if (oldIsPlaying === true && !isPlaying) {
          void onPause()
        }
      },
    )
    const timeSubscription = videoPlayer.addListener('timeUpdate', () => {
      setElapsedMs(mediaPlayer.getPositionMs())
      setDurationMs(mediaPlayer.getDurationMs())
    })
    const statusSubscription = videoPlayer.addListener('statusChange', ({ status, error }) => {
      setPlayerStatus(status)
      if (status === 'readyToPlay') {
        loadStartedAtRef.current = null
        refreshTracksFromPlayer()
      }
      if (status === 'error' && error?.message) {
        setError(error.message)
      }
    })

    loadStartedAtRef.current = Date.now()

    void (async () => {
      setSessionPreparing(true)
      setPlayerStatus(videoPlayer.status)
      setError(null)
      setPlaybackErrorView(null)
      try {
        const resumePositionMs = await resolveResumePositionMs(
          progressMediaId,
          startPositionMs,
          (id) => client.getProgress(id),
        )
        if (!alive.isAlive()) {
          return
        }
        const playback = await startLocalPlayback(
          client,
          mediaPlayer,
          mediaId,
          mediaKind,
          pairing.baseUrl,
          { resumePositionMs },
        )
        if (!alive.isAlive()) {
          if (playback.sessionId !== null && playback.sessionId !== '') {
            void client
              .deletePlaybackSession(playback.sessionId)
              .catch(() => undefined)
          }
          return
        }
        localSessionRef.current = playback.sessionId
        setPlaybackSession(playback.session)
        setElapsedMs(mediaPlayer.getPositionMs())
        setDurationMs(mediaPlayer.getDurationMs())
        setPlaying(mediaPlayer.isPlaying())
        if ((videoPlayer.status) === 'readyToPlay') {
          setPlayerStatus('readyToPlay')
          loadStartedAtRef.current = null
        }
      } catch (err) {
        if (!alive.isAlive()) {
          return
        }
        if (err instanceof PlaybackUnavailableError) {
          setPlaybackErrorView(describePlaybackError(err.reason, { serverName }))
        } else if (isLikelyNetworkError(err)) {
          setPlaybackErrorView(describePlaybackError('network', { serverName }))
        } else {
          const reason =
            err instanceof Error && err.message.trim() !== ''
              ? err.message
              : 'unknown'
          setPlaybackErrorView(describePlaybackError(reason, { serverName }))
        }
        setPlayerStatus('error')
      } finally {
        if (alive.isAlive()) {
          setSessionPreparing(false)
        }
      }
    })()

    return () => {
      alive.dispose()
      playingSubscription.remove()
      timeSubscription.remove()
      statusSubscription.remove()
      const sessionToDelete = localSessionRef.current
      if (sessionToDelete !== null && sessionToDelete !== '') {
        void client.deletePlaybackSession(sessionToDelete).catch(() => undefined)
      }
    }
  }, [
    mediaId,
    progressMediaId,
    mediaKind,
    mediaPlayer,
    pairing,
    playbackAttempt,
    refreshTracksFromPlayer,
    serverName,
    startPositionMs,
    videoPlayer,
  ])

  useEffect(() => {
    if (pairing === undefined) {
      return
    }
    const id = setInterval(() => {
      const startedAt = loadStartedAtRef.current
      setLoadElapsedMs(startedAt === null ? 0 : Date.now() - startedAt)
    }, 500)
    return () => {
      clearInterval(id)
    }
  }, [pairing, playbackAttempt])

  const retryStalledPlayback = useCallback(() => {
    setError(null)
    setPlaybackErrorView(null)
    setPlaybackAttempt((attempt) => attempt + 1)
  }, [])

  const onPlaybackErrorAction = useCallback(() => {
    if (playbackErrorView === null) {
      return
    }
    switch (playbackErrorView.kind) {
      case 'file_not_found':
      case 'parental_blocked':
      case 'unknown':
        onBack()
        break
      case 'unsupported_codec':
        setPlaybackErrorView(null)
        break
      case 'network':
        retryStalledPlayback()
        break
      default: {
        const _exhaustive: never = playbackErrorView.kind
        throw new Error(`Unhandled playback error kind: ${String(_exhaustive)}`)
      }
    }
  }, [onBack, playbackErrorView, retryStalledPlayback])

  const togglePlay = useCallback(() => {
    if (mediaPlayer.isPlaying()) {
      mediaPlayer.pause()
    } else {
      mediaPlayer.play()
    }
  }, [mediaPlayer])

  const seekBack = useCallback(() => {
    const next = seekByDeltaMs(mediaPlayer.getPositionMs(), -SEEK_STEP_MS, durationMs || null)
    mediaPlayer.seekToMs(next)
    setElapsedMs(next)
  }, [durationMs, mediaPlayer])

  const seekForward = useCallback(() => {
    const next = seekByDeltaMs(mediaPlayer.getPositionMs(), SEEK_STEP_MS, durationMs || null)
    mediaPlayer.seekToMs(next)
    setElapsedMs(next)
  }, [durationMs, mediaPlayer])

  const scrubTo = useCallback(
    (positionMs: number) => {
      mediaPlayer.seekToMs(positionMs)
      setElapsedMs(positionMs)
    },
    [mediaPlayer],
  )

  const enterFullScreen = useCallback(() => {
    void videoRef.current?.enterFullscreen()
  }, [])

  const trackButtonLabels = playerTrackButtonLabels(selectedAudioTrack, selectedSubtitleTrack)

  const onSelectAudioTrack = useCallback(
    (key: string) => {
      const track = findAudioTrackByKey(audioTracks, key)
      if (track !== null) {
        mediaPlayer.setAudioTrack(track)
        refreshTracksFromPlayer()
      }
      setOpenTrackPicker(null)
    },
    [audioTracks, mediaPlayer, refreshTracksFromPlayer],
  )

  const onSelectSubtitleTrack = useCallback(
    (key: string) => {
      const track = findSubtitleTrackByKey(subtitleTracks, key)
      mediaPlayer.setSubtitleTrack(track)
      refreshTracksFromPlayer()
      setOpenTrackPicker(null)
    },
    [mediaPlayer, refreshTracksFromPlayer, subtitleTracks],
  )

  const playOnTv = useCallback(() => {
    if (pairing === undefined) {
      return
    }
    setCastBusy(true)
    setError(null)
    const client = createClient({
      baseUrl: pairing.baseUrl,
      token: pairing.token,
      certSha256: pairing.certSha256,
    })
    void (async () => {
      try {
        const selectedId = await loadSelectedTv(store ?? createSecureStoreAdapter())
        const handoff = await castFromPlayerPosition({
          client,
          mediaId,
          progressMediaId,
          mediaKind,
          positionMs: mediaPlayer.getPositionMs(),
          localSessionId: localSessionRef.current,
          selectedTvId: selectedId,
          pausePlayer: () => {
            mediaPlayer.pause()
          },
        })
        localSessionRef.current = null
        onPlayOnTvHandoff(mediaId, mediaKind, handoff)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Play on TV failed')
      } finally {
        setCastBusy(false)
      }
    })()
  }, [mediaId, progressMediaId, mediaKind, mediaPlayer, onPlayOnTvHandoff, pairing, store])

  if (pairing === undefined) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  const displayTitle = title
  const mode = playbackSession?.mode ?? 'direct_play'
  const loadTimedOut = isPlayerLoadTimedOut(sessionPreparing, playerStatus, loadElapsedMs)
  const loadOverlayVisible =
    showPlayerLoadOverlay(sessionPreparing, playerStatus) && !loadTimedOut

  return (
    <View style={styles.container}>
      <View style={styles.videoFrame}>
        <VideoView
          ref={videoRef}
          style={styles.video}
          player={videoPlayer}
          nativeControls={false}
          contentFit="contain"
          fullscreenOptions={{ enable: true }}
        />
        {loadOverlayVisible ? (
          <View style={styles.loadOverlay} accessibilityRole="progressbar">
            <ActivityIndicator color={colors.accent} size="large" />
            <Text style={styles.loadOverlayText}>Loading video…</Text>
          </View>
        ) : null}
        {loadTimedOut ? (
          <View style={styles.loadOverlay}>
            <Text style={styles.loadOverlayText}>Video is taking too long to load.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={retryStalledPlayback}
              style={styles.retryButton}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}
        {playbackErrorView !== null ? (
          <View style={styles.stateOverlay}>
            <StateView
              title={playbackErrorView.title}
              body={playbackErrorView.body}
              action={
                playbackErrorView.actionLabel !== undefined
                  ? {
                      label: playbackErrorView.actionLabel,
                      onPress: onPlaybackErrorAction,
                    }
                  : undefined
              }
            />
          </View>
        ) : null}
      </View>
      {error !== null && playbackErrorView === null ? (
        <View style={styles.inlineError}>
          <StateView title="Something went wrong" body={error} />
        </View>
      ) : null}
      <PlayerControls
        title={displayTitle}
        playbackMode={mode}
        videoHeight={playbackSession?.videoHeight}
        elapsedMs={elapsedMs}
        durationMs={durationMs}
        playing={playing}
        castBusy={castBusy}
        onBack={onBack}
        onTogglePlay={togglePlay}
        onSeekBack={seekBack}
        onSeekForward={seekForward}
        onScrub={scrubTo}
        onFullScreen={enterFullScreen}
        onPlayOnTv={playOnTv}
        audioTrackLabel={trackButtonLabels.audio}
        subtitleTrackLabel={trackButtonLabels.subtitle}
        onOpenAudioTracks={() => { setOpenTrackPicker('audio'); }}
        onOpenSubtitleTracks={() => { setOpenTrackPicker('subtitle'); }}
      />
      <TrackPickerSheet
        visible={openTrackPicker === 'audio'}
        title="Audio track"
        options={audioTrackPickerOptions(audioTracks, selectedAudioTrack)}
        onSelect={onSelectAudioTrack}
        onDismiss={() => { setOpenTrackPicker(null); }}
      />
      <TrackPickerSheet
        visible={openTrackPicker === 'subtitle'}
        title="Subtitles"
        options={subtitleTrackPickerOptions(subtitleTracks, selectedSubtitleTrack)}
        onSelect={onSelectSubtitleTrack}
        onDismiss={() => { setOpenTrackPicker(null); }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  videoFrame: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000',
  },
  loadOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  stateOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    paddingHorizontal: 8,
  },
  inlineError: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  loadOverlayText: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
  },
  retryButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.accent,
  },
  retryButtonText: {
    color: colors.bg,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
  },
  video: {
    width: '100%',
    height: '100%',
  },
})