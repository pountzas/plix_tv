import { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { AGE_LIMIT_LABEL } from './devicesScreenCopy'
import { formatPegiLimitLabel, PEGI_LIMIT_OPTIONS } from './devicePegi'

type DevicePegiLimitRowProps = {
  currentMaxPegi: number | null | undefined
  valueLabel: string
  editable: boolean
  saving?: boolean
  onSelectLimit: (maxPegi: number | null) => void
}

export function DevicePegiLimitRow({
  currentMaxPegi,
  valueLabel,
  editable,
  saving = false,
  onSelectLimit,
}: DevicePegiLimitRowProps) {
  const insets = useSafeAreaInsets()
  const [pickerOpen, setPickerOpen] = useState(false)
  const label = valueLabel

  return (
    <View style={styles.row}>
      <Text style={styles.label}>{AGE_LIMIT_LABEL}</Text>
      {editable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change age limit"
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={() => {
            setPickerOpen(true)
          }}
          style={({ pressed }) => [
            styles.valueButton,
            pressed ? styles.valueButtonPressed : null,
            saving ? styles.valueButtonDisabled : null,
          ]}
        >
          <Text style={styles.valueText}>{label}</Text>
        </Pressable>
      ) : (
        <Text style={styles.valueTextReadOnly}>{label}</Text>
      )}

      <Modal
        visible={pickerOpen}
        animationType="slide"
        onRequestClose={() => {
          setPickerOpen(false)
        }}
      >
        <View style={[styles.modalRoot, { paddingTop: Math.max(insets.top, spacing.lg) }]}>
          <Text style={styles.modalTitle}>Age limit</Text>
          {PEGI_LIMIT_OPTIONS.map((option) => {
            const optionLabel = formatPegiLimitLabel(option)
            const selected =
              (option ?? null) === (currentMaxPegi ?? null) ||
              (option === null && (currentMaxPegi === null || currentMaxPegi === undefined))
            return (
              <Pressable
                key={optionLabel}
                accessibilityRole="button"
                onPress={() => {
                  onSelectLimit(option)
                  setPickerOpen(false)
                }}
              >
                <View style={[styles.optionRow, selected ? styles.optionRowSelected : null]}>
                  <Text style={styles.optionText}>{optionLabel}</Text>
                </View>
              </Pressable>
            )
          })}
          <Pressable
            accessibilityRole="button"
            style={styles.closeButton}
            onPress={() => {
              setPickerOpen(false)
            }}
          >
            <Text style={styles.closeButtonText}>Close</Text>
          </Pressable>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  label: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  valueButton: {
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  valueButtonPressed: {
    backgroundColor: colors.surface,
  },
  valueButtonDisabled: {
    opacity: 0.6,
  },
  valueText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.text,
    fontWeight: '600',
  },
  valueTextReadOnly: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
  },
  modalRoot: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  modalTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.md,
  },
  optionRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  optionRowSelected: {
    backgroundColor: colors.accentBg,
  },
  optionText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.text,
  },
  closeButton: {
    marginTop: spacing.lg,
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  closeButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.accent,
    fontWeight: '600',
  },
})