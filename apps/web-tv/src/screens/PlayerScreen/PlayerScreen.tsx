import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { mapKeyCode, type RemotePlatform } from '../../keys/remoteKeys'
import {
  PLAYER_OVERLAY_AUTO_HIDE_MS,
  PLAYER_OVERLAY_SEEK_STEP_MS,
  clampSeekPosition,
  reduceOverlayVisibility,
} from '../../player/overlayState'
import { playerKeyAction } from '../../player/playerKeyAction'
import type { ActivePlayer } from '../../player/remotePlayerController'
import { plixColors } from '../../theme/tokens'
import { PlayerOverlay } from './PlayerOverlay'

export type PlayerScreenProps = {
  title: string
  playbackMode: string
  streamSrc: string | null
  startPositionMs: number
  phase: 'loading' | 'unavailable' | 'playing'
  unavailableReason?: string
  onExit: () => void
  onBindPlayer: (player: ActivePlayer | null) => void
  onPlaybackStateChange: (state: {
    positionMs: number
    durationMs: number
    isPlaying: boolean
  }) => void
}

const shellStyle: CSSProperties = {
  position: 'relative',
  width: 1920,
  height: 1080,
  backgroundColor: '#000',
  overflow: 'hidden',
}

const messageStyle: CSSProperties = {
  color: plixColors.textPrimary,
  fontFamily: 'system-ui, sans-serif',
  fontSize: 24,
  padding: 48,
}

function remoteKeyPlatform(): RemotePlatform {
  if (typeof window === 'undefined') {
    return 'browser'
  }
  if (window.tizen) {
    return 'tizen'
  }
  if (window.webOS ?? window.PalmSystem) {
    return 'webos'
  }
  return 'browser'
}

export function PlayerScreen({
  title,
  playbackMode,
  streamSrc,
  startPositionMs,
  phase,
  unavailableReason,
  onExit,
  onBindPlayer,
  onPlaybackStateChange,
}: PlayerScreenProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [overlay, setOverlay] = useState(() =>
    reduceOverlayVisibility({ visible: true }, { kind: 'show' }),
  )
  const [positionMs, setPositionMs] = useState(0)
  const [durationMs, setDurationMs] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const scheduleOverlayHide = useCallback(() => {
    if (hideTimerRef.current != null) {
      clearTimeout(hideTimerRef.current)
    }
    hideTimerRef.current = setTimeout(() => {
      setOverlay((state) => reduceOverlayVisibility(state, { kind: 'hide' }))
    }, PLAYER_OVERLAY_AUTO_HIDE_MS)
  }, [])

  const bumpOverlay = useCallback(() => {
    setOverlay((state) =>
      reduceOverlayVisibility(state, { kind: 'userInteraction' }),
    )
    scheduleOverlayHide()
  }, [scheduleOverlayHide])

  const syncPlaybackState = useCallback(() => {
    const video = videoRef.current
    if (!video) {
      return
    }
    const position = Math.floor(video.currentTime * 1000)
    const duration =
      Number.isFinite(video.duration) && video.duration > 0
        ? Math.floor(video.duration * 1000)
        : 0
    setPositionMs(position)
    setDurationMs(duration)
    const playing = !video.paused && !video.ended
    setIsPlaying(playing)
    onPlaybackStateChange({ positionMs: position, durationMs: duration, isPlaying: playing })
  }, [onPlaybackStateChange])

  const seekBy = useCallback(
    (deltaMs: number) => {
      const video = videoRef.current
      if (!video) {
        return
      }
      const currentMs = Math.floor(video.currentTime * 1000)
      const duration =
        Number.isFinite(video.duration) && video.duration > 0
          ? Math.floor(video.duration * 1000)
          : 0
      const nextMs = clampSeekPosition(currentMs, deltaMs, duration)
      video.currentTime = nextMs / 1000
      syncPlaybackState()
      bumpOverlay()
    },
    [bumpOverlay, syncPlaybackState],
  )

  useEffect(() => {
    scheduleOverlayHide()
    return () => {
      if (hideTimerRef.current != null) {
        clearTimeout(hideTimerRef.current)
      }
    }
  }, [scheduleOverlayHide])

  useEffect(() => {
    const video = videoRef.current
    if (!video || phase !== 'playing' || !streamSrc) {
      onBindPlayer(null)
      return
    }

    const player: ActivePlayer = {
      pause: () => {
        video.pause()
        syncPlaybackState()
      },
      resume: () => {
        void video.play().catch(() => {})
        syncPlaybackState()
      },
      seekMs: (ms) => {
        video.currentTime = ms / 1000
        syncPlaybackState()
      },
      stop: () => {
        video.pause()
        syncPlaybackState()
      },
    }
    onBindPlayer(player)

    const onTimeUpdate = () => {
      syncPlaybackState()
    }
    const onPlay = () => {
      syncPlaybackState()
    }
    const onPause = () => {
      syncPlaybackState()
    }
    video.addEventListener('timeupdate', onTimeUpdate)
    video.addEventListener('play', onPlay)
    video.addEventListener('pause', onPause)

    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate)
      video.removeEventListener('play', onPlay)
      video.removeEventListener('pause', onPause)
      onBindPlayer(null)
    }
  }, [onBindPlayer, phase, streamSrc, syncPlaybackState])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !streamSrc || phase !== 'playing') {
      return
    }
    let cancelled = false
    video.src = streamSrc
    const applyStart = () => {
      if (cancelled) {
        return
      }
      if (startPositionMs > 0) {
        video.currentTime = startPositionMs / 1000
      }
      void video.play().catch(() => {})
      syncPlaybackState()
    }
    const onLoadedMetadata = () => {
      applyStart()
    }
    video.addEventListener('loadedmetadata', onLoadedMetadata)
    return () => {
      cancelled = true
      video.removeEventListener('loadedmetadata', onLoadedMetadata)
    }
  }, [phase, startPositionMs, streamSrc, syncPlaybackState])

  useEffect(() => {
    if (phase === 'unavailable' || phase === 'loading') {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- TV remotes expose keyCode
      const mapped = mapKeyCode(remoteKeyPlatform(), event.keyCode)
      if (!mapped) {
        return
      }
      if (mapped.action === 'back') {
        event.preventDefault()
        if (overlay.visible) {
          setOverlay((state) => reduceOverlayVisibility(state, { kind: 'hide' }))
          return
        }
        onExit()
        return
      }
      const action = playerKeyAction(mapped)
      if (!action) {
        return
      }
      event.preventDefault()
      const video = videoRef.current
      if (!video) {
        return
      }
      switch (action) {
        case 'showOverlay':
          bumpOverlay()
          break
        case 'seekBack':
          seekBy(-PLAYER_OVERLAY_SEEK_STEP_MS)
          break
        case 'seekForward':
          seekBy(PLAYER_OVERLAY_SEEK_STEP_MS)
          break
        case 'togglePlayPause':
          if (video.paused) {
            void video.play().catch(() => {})
          } else {
            video.pause()
          }
          bumpOverlay()
          syncPlaybackState()
          break
        case 'play':
          void video.play().catch(() => {})
          bumpOverlay()
          syncPlaybackState()
          break
        case 'pause':
          video.pause()
          bumpOverlay()
          syncPlaybackState()
          break
        case 'stop':
          video.pause()
          syncPlaybackState()
          onExit()
          break
        default: {
          const exhaustive: never = action
          return exhaustive
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [bumpOverlay, onExit, overlay.visible, phase, seekBy, syncPlaybackState])

  useEffect(() => {
    if (phase !== 'unavailable' && phase !== 'loading') {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- TV remotes expose keyCode
      const mapped = mapKeyCode(remoteKeyPlatform(), event.keyCode)
      if (mapped?.action === 'back') {
        event.preventDefault()
        onExit()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onExit, phase])

  if (phase === 'loading') {
    return (
      <main style={shellStyle} data-testid="player-screen-loading">
        <p style={messageStyle}>Loading…</p>
      </main>
    )
  }

  if (phase === 'unavailable') {
    return (
      <main style={shellStyle} data-testid="player-screen-unavailable">
        <p style={messageStyle}>{title || 'Unable to play'}</p>
        <p style={{ ...messageStyle, fontSize: 18, color: plixColors.textSecondary }}>
          {unavailableReason ?? 'This title cannot be played on this TV.'}
        </p>
      </main>
    )
  }

  return (
    <main style={shellStyle} data-testid="player-screen">
      <video
        ref={videoRef}
        data-testid="player-video"
        style={{ width: '100%', height: '100%' }}
        playsInline
      >
        <track kind="captions" />
      </video>
      <PlayerOverlay
        visible={overlay.visible}
        title={title}
        playbackMode={playbackMode}
        positionMs={positionMs}
        durationMs={durationMs}
        isPlaying={isPlaying}
      />
    </main>
  )
}