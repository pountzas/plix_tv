import { describe, expect, test } from 'vitest'
import { plixColors, plixFocus, plixSafeArea, plixSpacing } from './tokens'

describe('theme tokens', () => {
  test('colors match Android TV paper tokens', () => {
    expect(plixColors.background).toBe('#0E0F13')
    expect(plixColors.accent).toBe('#C084FC')
  })

  test('spacing scale matches design system', () => {
    expect(plixSpacing.xs).toBe(4)
    expect(plixSpacing.sm).toBe(8)
    expect(plixSpacing.md).toBe(12)
    expect(plixSpacing.lg).toBe(16)
    expect(plixSpacing.xl).toBe(24)
    expect(plixSpacing.xxl).toBe(32)
  })

  test('safe area and focus ring match Android TV', () => {
    expect(plixSafeArea.horizontal).toBe(96)
    expect(plixSafeArea.vertical).toBe(54)
    expect(plixFocus.ringWidthPx).toBe(2)
    expect(plixFocus.scale).toBe(1.05)
    expect(plixFocus.glowBlurPx).toBe(16)
  })
})