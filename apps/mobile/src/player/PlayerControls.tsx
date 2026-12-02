import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
} from 'react-native'
import { useCallback, useState } from 'react'
import { formatPlaybackDetails } from './playbackMeta'
import { formatPlaybackRange } from './playbackTime'
import { positionFromScrubRatio } from './playerSeek'
import type { PlaybackModeDto } from '../api/types'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'

export type PlayerControlsProps = {
  title: string
  playbackMode: PlaybackModeDto
  videoHeight?: number | null
  elapsedMs: number
  durationMs: number
  playing: boolean
  castBusy?: boolean
  onBack: () => void
  onTogglePlay: () => void
  onSeekBack: () => void
  onSeekForward: () => void
  onScrub: (positionMs: number) => void
  onFullScreen: () => void
  onPlayOnTv: () => void
  audioTrackLabel?: string
  subtitleTrackLabel?: string
  onOpenAudioTracks?: () => void
  onOpenSubtitleTracks?: () => void
}

export function PlayerControls({
  title,
  playbackMode,
  videoHeight,
  elapsedMs,
  durationMs,
  playing,
  castBusy = false,
  onBack,
  onTogglePlay,
  onSeekBack,
  onSeekForward,
  onScrub,
  onFullScreen,
  onPlayOnTv,
  audioTrackLabel,
  subtitleTrackLabel,
  onOpenAudioTracks,
  onOpenSubtitleTracks,
}: PlayerControlsProps) {
  const [scrubWidth, setScrubWidth] = useState(0)
  const onTrackLayout = useCallback((event: LayoutChangeEvent) => {
    setScrubWidth(event.nativeEvent.layout.width)
  }, [])

  const onScrubAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      if (event.nativeEvent.actionName === 'increment') {
        onSeekForward()
      } else if (event.nativeEvent.actionName === 'decrement') {
        onSeekBack()
      }
    },
    [onSeekBack, onSeekForward],
  )

  const timeLabel =
    durationMs > 0
      ? formatPlaybackRange(elapsedMs, durationMs)
      : formatPlaybackRange(elapsedMs, elapsedMs)
  const meta = formatPlaybackDetails({ mode: playbackMode, videoHeight })

  return (
    <View style={styles.shell}>
      <View style={styles.headerRow}>
        <Pressable onPress={onBack} accessibilityRole="button">
          <Text style={styles.back}>Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Now playing</Text>
        <Pressable onPress={onFullScreen} accessibilityRole="button">
          <Text style={styles.fullScreen}>Full screen</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.meta}>{meta}</Text>
      {audioTrackLabel !== undefined && subtitleTrackLabel !== undefined ? (
        <View style={styles.trackRow}>
          <Pressable
            onPress={onOpenAudioTracks}
            style={styles.trackButton}
            accessibilityRole="button"
            accessibilityLabel={audioTrackLabel}
          >
            <Text style={styles.trackButtonLabel}>{audioTrackLabel}</Text>
          </Pressable>
          <Pressable
            onPress={onOpenSubtitleTracks}
            style={styles.trackButton}
            accessibilityRole="button"
            accessibilityLabel={subtitleTrackLabel}
          >
            <Text style={styles.trackButtonLabel}>{subtitleTrackLabel}</Text>
          </Pressable>
        </View>
      ) : null}
      <Text style={styles.clock}>{timeLabel}</Text>
      <Pressable
        style={styles.scrubTrack}
        onLayout={onTrackLayout}
        onPress={(event) => {
          if (scrubWidth <= 0 || durationMs <= 0) {
            return
          }
          const ratio = event.nativeEvent.locationX / scrubWidth
          onScrub(positionFromScrubRatio(ratio, durationMs))
        }}
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position"
        accessibilityValue={{
          min: 0,
          max: durationMs,
          now: elapsedMs,
          text: timeLabel,
        }}
        accessibilityActions={[
          { name: 'increment', label: 'Seek forward 10 seconds' },
          { name: 'decrement', label: 'Seek back 10 seconds' },
        ]}
        onAccessibilityAction={onScrubAccessibilityAction}
      >
        <View
          style={[
            styles.scrubFill,
            {
              width:
                durationMs > 0
                  ? `${Math.min(100, (elapsedMs / durationMs) * 100)}%`
                  : '0%',
            },
          ]}
        />
      </Pressable>
      <View style={styles.transportRow}>
        <Pressable
          onPress={onSeekBack}
          style={styles.transportButton}
          accessibilityRole="button"
          accessibilityLabel="Seek back 10 seconds"
        >
          <Text style={styles.transportLabel}>⟲10</Text>
        </Pressable>
        <Pressable
          onPress={onTogglePlay}
          style={[styles.transportButton, styles.playButton]}
          accessibilityRole="button"
        >
          <Text style={styles.playLabel}>{playing ? 'Pause' : 'Play'}</Text>
        </Pressable>
        <Pressable
          onPress={onSeekForward}
          style={styles.transportButton}
          accessibilityRole="button"
          accessibilityLabel="Seek forward 10 seconds"
        >
          <Text style={styles.transportLabel}>10⟳</Text>
        </Pressable>
      </View>
      <View style={styles.footerActions}>
        <Pressable
          onPress={onPlayOnTv}
          disabled={castBusy}
          style={[styles.playOnTv, castBusy ? styles.playOnTvDisabled : null]}
          accessibilityRole="button"
        >
          <Text style={styles.playOnTvLabel}>Play on TV</Text>
        </Pressable>
        <Text style={styles.caption}>Progress saves when you pause.</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  shell: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
    backgroundColor: colors.bg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  back: {
    color: colors.accent,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
  },
  headerTitle: {
    color: colors.textMuted,
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  fullScreen: {
    color: colors.accent,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
  },
  meta: {
    color: colors.textMuted,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
  },
  trackRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  trackButton: {
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
  },
  trackButtonLabel: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    fontWeight: '600',
  },
  clock: {
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: typography.size.body,
  },
  scrubTrack: {
    height: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
    marginVertical: spacing.sm,
  },
  scrubFill: {
    height: '100%',
    backgroundColor: colors.accentStrong,
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    marginVertical: spacing.sm,
  },
  transportButton: {
    minWidth: 72,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  transportLabel: {
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: typography.size.body,
  },
  playButton: {
    borderRadius: radius.full,
    backgroundColor: colors.accentBg,
    paddingHorizontal: spacing.xl,
  },
  playLabel: {
    color: colors.accent,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
  },
  footerActions: {
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  playOnTv: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  playOnTvDisabled: {
    opacity: 0.5,
  },
  playOnTvLabel: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
  },
  caption: {
    color: colors.textSubtle,
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    textAlign: 'center',
  },
})