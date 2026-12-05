import { Modal, Pressable, ScrollView, StyleSheet, Text } from 'react-native'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'

export type TrackPickerOption = {
  key: string
  label: string
}

type TrackPickerSheetProps = {
  visible: boolean
  title: string
  options: TrackPickerOption[]
  onSelect: (key: string) => void
  onDismiss: () => void
}

export function TrackPickerSheet({
  visible,
  title,
  options,
  onSelect,
  onDismiss,
}: TrackPickerSheetProps) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onDismiss}>
      <Pressable style={styles.backdrop} onPress={onDismiss} accessibilityRole="button">
        <Pressable
          style={styles.sheet}
          onPress={(event) => {
            event.stopPropagation()
          }}
        >
          <Text style={styles.title}>{title}</Text>
          <ScrollView style={styles.list}>
            {options.map((option) => (
              <Pressable
                key={option.key}
                onPress={() => { onSelect(option.key); }}
                style={styles.row}
                accessibilityRole="button"
              >
                <Text style={styles.rowLabel}>{option.label}</Text>
              </Pressable>
            ))}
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
    maxHeight: '55%',
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
  },
  list: {
    flexGrow: 0,
  },
  row: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowLabel: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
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