import { Modal, Pressable, ScrollView, StyleSheet, Text } from 'react-native'
import type { MediaKindDto, MediaVersionDto, PlixClient } from '../api/types'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { TitleVersionPickerSection } from './TitleVersionPickerSection'
import type { TitlePlayHandler } from './useTitleVersions'
import { useTitleVersions } from './useTitleVersions'

type TitleVersionPickerSheetProps = {
  visible: boolean
  client: PlixClient
  mediaKind: Extract<MediaKindDto, 'movie' | 'episode'>
  titleId: string
  titleLabel: string
  startPositionMs?: number
  initialVersions?: MediaVersionDto[]
  onPlay: TitlePlayHandler
  onDismiss: () => void
}

export function TitleVersionPickerSheet({
  visible,
  client,
  mediaKind,
  titleId,
  titleLabel,
  startPositionMs,
  initialVersions,
  onPlay,
  onDismiss,
}: TitleVersionPickerSheetProps) {
  const picker = useTitleVersions(client, mediaKind, titleId, initialVersions)

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onDismiss}>
      <Pressable style={styles.backdrop} onPress={onDismiss} accessibilityRole="button">
        <Pressable
          style={styles.sheet}
          onPress={(event) => {
            event.stopPropagation()
          }}
        >
          <Text style={styles.sheetTitle}>Choose a version</Text>
          <ScrollView style={styles.scroll}>
            <TitleVersionPickerSection
              titleLabel={titleLabel}
              versions={picker.versions}
              playModeById={picker.playModeById}
              selectedVersionId={picker.selectedVersionId}
              defaultVersionId={picker.defaultVersionId}
              onSelectVersionId={picker.setSelectedVersionId}
              onPlaySelected={() => {
                picker.playTitle(onPlay, titleLabel, startPositionMs)
                onDismiss()
              }}
            />
          </ScrollView>
          <Pressable onPress={onDismiss} style={styles.dismiss} accessibilityRole="button">
            <Text style={styles.dismissLabel}>Close</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  sheet: {
    maxHeight: '70%',
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  sheetTitle: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
  },
  scroll: {
    flexGrow: 0,
  },
  dismiss: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  dismissLabel: {
    color: colors.accent,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
  },
})