/** Design tokens aligned with apps/android-tv PlixDesignTokens + PlixFocusSpec. */
export const plixColors = {
  background: '#0E0F13',
  surface: '#17181F',
  surfaceRaised: '#1F2029',
  border: '#2E303A',
  textPrimary: '#F3F4F6',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',
  accent: '#C084FC',
  accentStrong: '#A855F7',
  danger: '#F87171',
  success: '#4ADE80',
} as const

export const plixSpacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const

export const plixRadius = {
  sm: 6,
  md: 10,
  lg: 16,
} as const

/** 1920×1080 safe area in CSS px (matches Android 96 / 54 at 1080p). */
export const plixSafeArea = {
  horizontal: 96,
  vertical: 54,
} as const

export const plixFocus = {
  ringColor: plixColors.accent,
  ringWidthPx: 2,
  scale: 1.05,
  glowBlurPx: 16,
  cornerRadiusPx: plixRadius.md,
} as const

export function focusedBoxShadow(): string {
  return `0 0 ${plixFocus.glowBlurPx}px ${plixFocus.ringColor}`
}