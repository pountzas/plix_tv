import { expect, test } from 'vitest'
import { colors, fonts, radius, spacing, typography } from './tokens'

test('colors match Paper mobile design system', () => {
  expect(colors.bg).toBe('#0E0F13')
  expect(colors.surface).toBe('#17181F')
  expect(colors.surfaceRaised).toBe('#1F2029')
  expect(colors.border).toBe('#2E303A')
  expect(colors.text).toBe('#F3F4F6')
  expect(colors.textMuted).toBe('#9CA3AF')
  expect(colors.textSubtle).toBe('#6B7280')
  expect(colors.accent).toBe('#C084FC')
  expect(colors.accentStrong).toBe('#A855F7')
  expect(colors.accentBg).toBe('rgba(192, 132, 252, 0.15)')
  expect(colors.danger).toBe('#F87171')
  expect(colors.success).toBe('#4ADE80')
})

test('typography sizes match design', () => {
  expect(typography.size.caption).toBe(12)
  expect(typography.size.body).toBe(15)
  expect(typography.size.title).toBe(20)
  expect(typography.size.display).toBe(28)
})

test('font families name Inter and Roboto Mono', () => {
  expect(fonts.sans).toBe('Inter')
  expect(fonts.mono).toBe('RobotoMono')
})

test('spacing scale matches design', () => {
  expect(spacing.xs).toBe(4)
  expect(spacing.sm).toBe(8)
  expect(spacing.md).toBe(12)
  expect(spacing.lg).toBe(16)
  expect(spacing.xl).toBe(24)
  expect(spacing.xxl).toBe(32)
})

test('radius scale matches design', () => {
  expect(radius.sm).toBe(6)
  expect(radius.md).toBe(10)
  expect(radius.lg).toBe(16)
  expect(radius.full).toBe(999)
})