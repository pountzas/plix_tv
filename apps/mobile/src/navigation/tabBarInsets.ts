import { spacing } from '../theme/tokens'

export function tabBarPaddingBottom(insetsBottom: number): number {
  return Math.max(insetsBottom, spacing.sm)
}