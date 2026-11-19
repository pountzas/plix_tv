import { useVideoPlayer, VideoView, type VideoView as VideoViewType } from 'expo-video'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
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
  type PairingState,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import {
  PlaybackUnavailableError,
  startLocalPlayback,
} from '../player/createPlayback'
import { createExpoVideoPlayer } from '../player/ExpoVideoPlayer'
import { PlayerControls } from '../player/PlayerControls'
import { SEEK_STEP_MS, seekByDeltaMs } from '../player/playerSeek'
import { wireProgressOnPause } from '../player/progressOnPause'
import { resolveResumePositionMs } from '../player/resumePlayback'
import { colors } from '../theme/tokens'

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
  const [pairing, setPairing] = useState<PairingState | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(true)
  const [playbackSession, setPlaybackSession] = useState<PlaybackSessionResponse | null>(
    null,
  )
  const [elapsedMs, setElapsedMs] = useState(0)
  const [durationMs, setDurationMs] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [castBusy, setCastBusy] = useState(false)
  const localSessionRef = useRef<string | null>(null)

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
    let cancelled = false
    void (async () => {
      const loaded = await loadPairing(store ?? createSecureStoreAdapter())
      if (cancelled) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      setPairing(loaded)
    })()
    return () => {
      cancelled = true
    }
  }, [onNeedPair, store])

  useEffect(() => {
    if (pairing === undefined || pairing === null) {
      return
    }

    localSessionRef.current = null
    let cancelled = false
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
        if (oldIsPlaying === true && isPlaying === false) {
          void onPause()
        }
      },
    )
    const timeSubscription = videoPlayer.addListener('timeUpdate', () => {
      setElapsedMs(mediaPlayer.getPositionMs())
      setDurationMs(mediaPlayer.getDurationMs())
    })

    void (async () => {
      setStarting(true)
      setError(null)
      try {
        const resumePositionMs = await resolveResumePositionMs(
          mediaId,
          startPositionMs,
          (id) => client.getProgress(id),
        )
        if (cancelled) {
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
        if (cancelled) {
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
      } catch (err) {
        if (cancelled) {
          return
        }
        if (err instanceof PlaybackUnavailableError) {
          setError(err.message)
        } else {
          setError(err instanceof Error ? err.message : 'Playback failed')
        }
      } finally {
        if (!cancelled) {
          setStarting(false)
        }
      }
    })()

    return () => {
      cancelled = true
      playingSubscription.remove()
      timeSubscription.remove()
      const sessionToDelete = localSessionRef.current
      if (sessionToDelete !== null && sessionToDelete !== '') {
        void client.deletePlaybackSession(sessionToDelete).catch(() => undefined)
      }
    }
  }, [mediaId, mediaKind, mediaPlayer, pairing, startPositionMs, videoPlayer])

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

  const playOnTv = useCallback(() => {
    if (pairing === undefined || pairing === null) {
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

  return (
    <View style={styles.container}>
      {starting ? (
        <View style={styles.centeredOverlay}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : null}
      {error !== null ? <Text style={styles.error}>{error}</Text> : null}
      <VideoView
        ref={videoRef}
        style={styles.video}
        player={videoPlayer}
        nativeControls={false}
        contentFit="contain"
        fullscreenOptions={{ enable: true }}
      />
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
  centeredOverlay: {
    position: 'absolute',
    top: 80,
    left: 0,
    right: 0,
    zIndex: 2,
    alignItems: 'center',
  },
  error: {
    color: colors.danger,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  video: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000',
  },
})