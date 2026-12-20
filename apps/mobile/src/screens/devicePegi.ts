export const PEGI_LIMIT_OPTIONS = [null, 3, 7, 12, 16, 18] as const

export function formatPegiLimitLabel(maxPegi: number | null | undefined): string {
  if (maxPegi === null || maxPegi === undefined) {
    return 'No limit'
  }
  return `PEGI ${maxPegi}`
}

export function isValidPegiLimit(maxPegi: number | null): boolean {
  if (maxPegi === null) {
    return true
  }
  return (PEGI_LIMIT_OPTIONS as readonly (number | null)[]).includes(maxPegi)
}