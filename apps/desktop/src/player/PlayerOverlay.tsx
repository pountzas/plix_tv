import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PlaybackContext } from '../stores/playerChromeStore'
import { formatPlayerTitleLine } from './playbackMeta'
import { formatPlaybackRange } from './playbackTime'
import {
  formatMpvTrackButtonLabel,
  type MpvPlaybackState,
  type MpvTrack,
} from './mpvPlayerTypes'
import { overlayShouldShow, PLAYER_OVERLAY_HIDE_MS } from './overlayAutoHide'
import { positionFromScrubRatio, SEEK_STEP_MS, seekByDeltaMs } from './playerSeek'
import { savePlaybackProgressNow } from './usePlayerProgressSave'

export type PlayerOverlayProps = {
  baseUrl: string
  context: PlaybackContext
  playback: MpvPlaybackState
  onStop: () => void
}

export function PlayerOverlay({
  baseUrl,
  context,
  playback,
  onStop,
}: PlayerOverlayProps) {
  const [lastActivityMs, setLastActivityMs] = useState(() => Date.now())
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [scrubWidth, setScrubWidth] = useState(0)
  const shellRef = useRef<HTMLDivElement>(null)
  const visible = overlayShouldShow(lastActivityMs, nowMs)

  const bumpActivity = useCallback(() => {
    setLastActivityMs(Date.now())
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 500)
    return () => {
      window.clearInterval(timer)
    }
  }, [])

  const selectedAudio = useMemo(
    () =>
      playback.audioTracks.find((track) => track.id === playback.audioId) ??
      null,
    [playback.audioId, playback.audioTracks],
  )
  const selectedSubtitle = useMemo(
    () =>
      playback.subtitleTracks.find((track) => track.id === playback.subtitleId) ??
      null,
    [playback.subtitleId, playback.subtitleTracks],
  )

  const titleLine = useMemo(
    () =>
      formatPlayerTitleLine({
        title: context.title,
        year: context.year,
        mode: context.playbackMode,
        videoHeight: context.videoHeight,
      }),
    [context],
  )

  const timeLabel =
    playback.durationMs > 0
      ? formatPlaybackRange(playback.positionMs, playback.durationMs)
      : formatPlaybackRange(playback.positionMs, playback.positionMs)

  const togglePlay = useCallback(async () => {
    bumpActivity()
    if (playback.paused) {
      await invoke('player_resume')
    } else {
      await invoke('player_pause')
      await savePlaybackProgressNow({
        baseUrl,
        mediaId: context.mediaId,
        positionMs: playback.positionMs,
        durationMs: playback.durationMs,
      })
    }
  }, [baseUrl, bumpActivity, context.mediaId, playback.durationMs, playback.paused, playback.positionMs])

  const seekTo = useCallback(
    async (positionMs: number) => {
      bumpActivity()
      await invoke('player_seek', { positionMs })
    },
    [bumpActivity],
  )

  const seekByDelta = useCallback(
    async (deltaMs: number) => {
      const next = seekByDeltaMs(
        playback.positionMs,
        deltaMs,
        playback.durationMs > 0 ? playback.durationMs : null,
      )
      await seekTo(next)
    },
    [playback.durationMs, playback.positionMs, seekTo],
  )

  const onBack = useCallback(async () => {
    await savePlaybackProgressNow({
      baseUrl,
      mediaId: context.mediaId,
      positionMs: playback.positionMs,
      durationMs: playback.durationMs,
    })
    await invoke('player_stop')
    onStop()
  }, [baseUrl, context.mediaId, onStop, playback.durationMs, playback.positionMs])

  const toggleFullScreen = useCallback(async () => {
    bumpActivity()
    const appWindow = getCurrentWindow()
    const fullscreen = await appWindow.isFullscreen()
    await appWindow.setFullscreen(!fullscreen)
  }, [bumpActivity])

  useEffect(() => {
    const host = shellRef.current?.closest('.player-stage')
    if (host == null) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLSelectElement) {
        return
      }
      bumpActivity()
      switch (event.key) {
        case ' ':
          event.preventDefault()
          void togglePlay()
          break
        case 'ArrowLeft':
          event.preventDefault()
          void seekByDelta(-SEEK_STEP_MS)
          break
        case 'ArrowRight':
          event.preventDefault()
          void seekByDelta(SEEK_STEP_MS)
          break
        case 'f':
        case 'F':
          event.preventDefault()
          void toggleFullScreen()
          break
        default:
          break
      }
    }

    host.addEventListener('keydown', onKeyDown)
    host.addEventListener('mousemove', bumpActivity)
    return () => {
      host.removeEventListener('keydown', onKeyDown)
      host.removeEventListener('mousemove', bumpActivity)
    }
  }, [bumpActivity, seekByDelta, toggleFullScreen, togglePlay])

  const onAudioChange = async (trackId: number) => {
    bumpActivity()
    await invoke('player_set_audio', { trackId })
  }

  const onSubtitleChange = async (trackId: number | null) => {
    bumpActivity()
    await invoke('player_set_subtitle', { trackId })
  }

  return (
    <div
      ref={shellRef}
      className={
        visible ? 'player-overlay' : 'player-overlay player-overlay--hidden'
      }
      data-testid="player-overlay"
      onMouseMove={bumpActivity}
      onFocus={bumpActivity}
      tabIndex={-1}
    >
      <motionGradient />
      <header className="player-overlay__top">
        <button type="button" className="player-overlay__back" onClick={() => { void onBack(); }}>
          Back to {context.title}
        </button>
      </header>
      <div className="player-overlay__body">
        <p className="player-overlay__title">{titleLine}</p>
        <div className="player-overlay__tracks">
          <label className="player-overlay__track">
            Audio
            <select
              value={playback.audioId ?? ''}
              onChange={(event) => {
                const id = Number(event.target.value)
                if (!Number.isNaN(id)) {
                  void onAudioChange(id)
                }
              }}
            >
              {playback.audioTracks.map((track: MpvTrack) => (
                <option key={track.id} value={track.id}>
                  {formatMpvTrackButtonLabel(track, 'Audio')}
                </option>
              ))}
            </select>
          </label>
          <label className="player-overlay__track">
            Subtitles
            <select
              value={playback.subtitleId ?? 'off'}
              onChange={(event) => {
                const value = event.target.value
                void onSubtitleChange(value === 'off' ? null : Number(value))
              }}
            >
              <option value="off">Off</option>
              {playback.subtitleTracks.map((track) => (
                <option key={track.id} value={track.id}>
                  {formatMpvTrackButtonLabel(track, 'Subtitle')}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="player-overlay__clock">{timeLabel}</p>
        <button
          type="button"
          className="player-overlay__scrub"
          aria-label="Playback position"
          onClick={(event) => {
            if (scrubWidth <= 0 || playback.durationMs <= 0) {
              return
            }
            const rect = event.currentTarget.getBoundingClientRect()
            const ratio = (event.clientX - rect.left) / scrubWidth
            void seekTo(positionFromScrubRatio(ratio, playback.durationMs))
          }}
          ref={(node) => {
            if (node != null) {
              setScrubWidth(node.clientWidth)
            }
          }}
        >
          <span
            className="player-overlay__scrub-fill"
            style={{
              width:
                playback.durationMs > 0
                  ? `${Math.min(100, (playback.positionMs / playback.durationMs) * 100).toString()}%`
                  : '0%',
            }}
          />
        </button>
        <div className="player-overlay__transport">
          <button type="button" onClick={() => { void seekByDelta(-SEEK_STEP_MS); }}>
            ⟲10
          </button>
          <button type="button" className="player-overlay__play" onClick={() => { void togglePlay(); }}>
            {playback.paused ? 'Play' : 'Pause'}
          </button>
          <button type="button" onClick={() => { void seekByDelta(SEEK_STEP_MS); }}>
            10⟳
          </button>
        </div>
      </div>
      <footer className="player-overlay__hint">
        Space play/pause · ←/→ ±10s · F full screen · hides after{' '}
        {Math.round(PLAYER_OVERLAY_HIDE_MS / 1000)}s idle
      </footer>
    </div>
  )
}

function motionGradient() {
  return <div className="player-overlay__shade" aria-hidden />
}