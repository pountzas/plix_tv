import { Pressable, StyleSheet, Text, View } from 'react-native'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import type { UnpairUiState } from './useSettingsUnpair'

type SettingsUnpairSectionProps = {
  serverName: string
  unpairBusy: boolean
  unpairUi: UnpairUiState
  onUnpair: () => void
  onForgetLocally: () => void
}

export function SettingsUnpairSection({
  serverName,
  unpairBusy,
  unpairUi,
  onUnpair,
  onForgetLocally,
}: SettingsUnpairSectionProps) {
  return (
    <View style={styles.dangerCard}>
      <Text style={styles.dangerCopy}>
        Unpair this phone: Removes this phone from {serverName} and deletes its saved
        token.
      </Text>
      <Pressable
        style={[styles.dangerButton, unpairBusy && styles.buttonDisabled]}
        onPress={() => void onUnpair()}
        disabled={unpairBusy}
      >
        <Text style={styles.dangerButtonText}>
          {unpairBusy ? 'Unpairing…' : 'Unpair this phone'}
        </Text>
      </Pressable>
      {unpairUi.kind !== 'idle' ? (
        <>
          <Text style={styles.errorText}>{unpairUi.message}</Text>
          {unpairUi.kind === 'server' ? (
            <Pressable
              style={[styles.secondaryButton, unpairBusy && styles.buttonDisabled]}
              onPress={() => void onForgetLocally()}
              disabled={unpairBusy}
            >
              <Text style={styles.secondaryButtonText}>Forget locally</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  dangerCard: {
    marginTop: spacing.lg,
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    backgroundColor: 'rgba(248, 113, 113, 0.08)',
  },
  dangerCopy: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.danger,
    lineHeight: 22,
  },
  dangerButton: {
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    backgroundColor: colors.danger,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  dangerButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '700',
    color: colors.bg,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  errorText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.danger,
  },
  secondaryButton: {
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  secondaryButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
})