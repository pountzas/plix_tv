import { useVideoPlayer, VideoView, type VideoView as VideoViewType } from 'expo-video'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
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

type TvHandoff = {
  sessionId: string
  tvName: string
}

type PlayerScreenProps = {
  mediaId: string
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
  mediaKind,
  title,
  startPositionMs,
  onBack,
  onNeedPair,
  onPlayOnTvHandoff,
  store,
}: PlayerScreenProps) {
  const [pairing, setPairing] = useState<StoredPairing | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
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
      mediaId,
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
      try {
        const resumePositionMs = await resolveResumePositionMs(
          mediaId,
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
          setError(err.message)
        } else {
          setError(err instanceof Error ? err.message : 'Playback failed')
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
    mediaKind,
    mediaPlayer,
    pairing,
    playbackAttempt,
    refreshTracksFromPlayer,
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
    setPlaybackAttempt((attempt) => attempt + 1)
  }, [])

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
  }, [mediaId, mediaKind, mediaPlayer, onPlayOnTvHandoff, pairing, store])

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
      {error !== null ? <Text style={styles.error}>{error}</Text> : null}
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
      </View>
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
  error: {
    color: colors.danger,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  video: {
    width: '100%',
    height: '100%',
  },
})