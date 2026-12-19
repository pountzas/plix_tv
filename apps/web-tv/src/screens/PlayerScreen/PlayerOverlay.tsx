import type { CSSProperties } from 'react'
import {
  buildPlayerHeader,
  formatPlayerTimestamp,
  playbackModeLabel,
  scrubberProgressPercent,
} from '../../player/overlayState'
import { plixColors, plixSafeArea, plixSpacing } from '../../theme/tokens'

type PlayerOverlayProps = {
  visible: boolean
  title: string
  playbackMode: string
  positionMs: number
  durationMs: number
  isPlaying: boolean
}

const rootStyle = (visible: boolean): CSSProperties => ({
  position: 'absolute',
  left: 0,
  top: 0,
  width: '100%',
  height: '100%',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
  padding: `${plixSafeArea.vertical + plixSpacing.xxl}px ${plixSafeArea.horizontal}px ${plixSafeArea.vertical}px`,
  backgroundColor: visible ? 'rgba(0, 0, 0, 0.6)' : 'transparent',
  opacity: visible ? 1 : 0,
  pointerEvents: visible ? 'auto' : 'none',
  transition: 'opacity 180ms ease',
})

const headerStyle: CSSProperties = {
  color: plixColors.textPrimary,
  fontSize: 22,
  fontWeight: 600,
  margin: 0,
}

const timeStyle: CSSProperties = {
  color: plixColors.textSecondary,
  fontSize: 18,
  marginBottom: plixSpacing.md,
}

const scrubberTrack: CSSProperties = {
  width: '100%',
  height: 6,
  borderRadius: 3,
  backgroundColor: plixColors.border,
  overflow: 'hidden',
  marginBottom: plixSpacing.lg,
}

const transportRow: CSSProperties = {
  display: 'flex',
  flexDirection: 'row',
  alignItems: 'center',
}

const transportLabel: CSSProperties = {
  color: plixColors.textPrimary,
  fontSize: 18,
  fontWeight: 600,
  marginRight: plixSpacing.xl,
}

const transportPlay: CSSProperties = {
  ...transportLabel,
  color: plixColors.accent,
}

export function PlayerOverlay({
  visible,
  title,
  playbackMode,
  positionMs,
  durationMs,
  isPlaying,
}: PlayerOverlayProps) {
  const header = buildPlayerHeader(title, playbackModeLabel(playbackMode))
  const timeLabel =
    durationMs > 0
      ? `${formatPlayerTimestamp(positionMs)} / ${formatPlayerTimestamp(durationMs)}`
      : formatPlayerTimestamp(positionMs)

  return (
    <div
      aria-hidden={!visible}
      data-testid="player-overlay"
      data-visible={visible ? 'true' : 'false'}
      style={rootStyle(visible)}
    >
      <div>
        {header ? <p style={headerStyle}>{header}</p> : null}
      </div>
      <div>
        <p style={timeStyle}>{timeLabel}</p>
        <div style={scrubberTrack}>
          <div
            data-testid="player-scrubber-fill"
            style={{
              width: `${scrubberProgressPercent(positionMs, durationMs)}%`,
              height: '100%',
              backgroundColor: plixColors.accentStrong,
            }}
          />
        </div>
        <div style={transportRow}>
          <span style={transportLabel}>⟲ 10s</span>
          <span style={transportPlay}>{isPlaying ? 'Pause' : 'Play'}</span>
          <span style={transportLabel}>10s ⟳</span>
        </div>
      </div>
    </div>
  )
}