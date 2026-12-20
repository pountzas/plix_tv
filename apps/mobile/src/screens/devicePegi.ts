export const PEGI_LIMIT_OPTIONS = [null, 3, 7, 12, 16, 18] as const

export function formatPegiLimitLabel(maxPegi: number | null | undefined): string {
  if (maxPegi === null || maxPegi === undefined) {
    return 'No limit'
  }
  return `PEGI ${maxPegi}`
}