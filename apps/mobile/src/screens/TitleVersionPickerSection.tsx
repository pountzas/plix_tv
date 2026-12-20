import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { MediaVersionDto, PlaybackModeDto } from '../api/types'
import {
  formatVersionPlayHint,
  playVersionButtonLabel,
  titleVersionPickerIntro,
} from '../player/mediaVersions'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'

type TitleVersionPickerSectionProps = {
  titleLabel: string
  versions: MediaVersionDto[]
  playModeById: Map<string, PlaybackModeDto>
  selectedVersionId: string
  defaultVersionId: string
  onSelectVersionId: (versionId: string) => void
  onPlaySelected: () => void
}

export function TitleVersionPickerSection({
  titleLabel,
  versions,
  playModeById,
  selectedVersionId,
  defaultVersionId,
  onSelectVersionId,
  onPlaySelected,
}: TitleVersionPickerSectionProps) {
  const selected = versions.find((version) => version.id === selectedVersionId)
  const intro = titleVersionPickerIntro(titleLabel, versions.length)

  return (
    <View style={styles.section}>
      <Text style={styles.intro}>{intro}</Text>
      {versions.map((version) => {
        const selectedCard = version.id === selectedVersionId
        const mode = playModeById.get(version.id) ?? 'transcode'
        const isDefault = version.id === defaultVersionId
        return (
          <Pressable
            key={version.id}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedCard }}
            onPress={() => {
              onSelectVersionId(version.id)
            }}
            style={[styles.card, selectedCard ? styles.cardSelected : null]}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.cardLabel}>{version.label}</Text>
              {isDefault ? (
                <View style={styles.defaultBadge}>
                  <Text style={styles.defaultBadgeText}>DEFAULT</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.cardFileName}>{version.fileName}</Text>
            <Text style={styles.cardHint}>{formatVersionPlayHint(mode)}</Text>
          </Pressable>
        )
      })}
      {selected !== undefined && (
        <Pressable
          style={styles.playButton}
          accessibilityRole="button"
          onPress={onPlaySelected}
        >
          <Text style={styles.playButtonText}>
            {playVersionButtonLabel(selected.label)}
          </Text>
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  intro: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
    lineHeight: 22,
  },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.surfaceRaised,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardLabel: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  defaultBadge: {
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  defaultBadgeText: {
    fontFamily: fonts.mono,
    fontSize: typography.size.caption,
    fontWeight: '700',
    color: colors.bg,
  },
  cardFileName: {
    fontFamily: fonts.mono,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  cardHint: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  playButton: {
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  playButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.bg,
  },
})