import { StyleSheet } from 'react-native'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'

export const serverConnectionStyles = StyleSheet.create({
  badge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  badgeOnline: {
    backgroundColor: 'rgba(74, 222, 128, 0.15)',
  },
  badgeOffline: {
    backgroundColor: 'rgba(248, 113, 113, 0.15)',
  },
  badgeChecking: {
    backgroundColor: colors.surfaceRaised,
  },
  badgeText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    fontWeight: '600',
  },
  badgeTextOnline: {
    color: colors.success,
  },
  badgeTextOffline: {
    color: colors.danger,
  },
  badgeTextChecking: {
    color: colors.textMuted,
  },
  metaLabel: {
    marginTop: spacing.sm,
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  address: {
    fontFamily: fonts.mono,
    fontSize: typography.size.body,
    color: colors.text,
  },
  healthMono: {
    fontFamily: fonts.mono,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  screenShell: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  screenContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  screenTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.display,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    marginTop: spacing.md,
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    color: colors.text,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
})