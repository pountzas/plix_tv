import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'

export type StateViewAction = {
  label: string
  onPress: () => void
}

export type StateViewProps = {
  icon?: ReactNode
  title?: string
  body: string
  action?: StateViewAction
  testID?: string
}

export function StateView({ icon, title, body, action, testID }: StateViewProps) {
  return (
    <View style={styles.container} testID={testID} accessibilityRole="summary">
      {icon !== undefined ? <View style={styles.iconWrap}>{icon}</View> : null}
      {title !== undefined && title !== '' ? (
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <Text style={styles.body}>{body}</Text>
      {action !== undefined ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [styles.action, pressed ? styles.actionPressed : null]}
        >
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    gap: spacing.md,
  },
  iconWrap: {
    marginBottom: spacing.xs,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    textAlign: 'center',
  },
  body: {
    color: colors.textMuted,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    lineHeight: 22,
    textAlign: 'center',
  },
  action: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
  },
  actionPressed: {
    backgroundColor: colors.accentStrong,
  },
  actionText: {
    color: colors.bg,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
  },
})