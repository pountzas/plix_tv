import { StyleSheet, Text, View } from 'react-native'
import { colors, fonts, spacing, typography } from '../../theme/tokens'

export function SettingsPlaceholder() {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>Settings</Text>
      <Text style={styles.subtitle}>Coming in a later update.</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: spacing.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    color: colors.text,
    fontWeight: '600',
  },
  subtitle: {
    marginTop: spacing.sm,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
  },
})