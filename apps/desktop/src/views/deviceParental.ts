export const PEGI_LIMIT_OPTIONS = [null, 3, 7, 12, 16, 18] as const

export function pegiLimitOptionLabel(maxPegi: number | null): string {
  if (maxPegi === null) {
    return 'No limit'
  }
  return String(maxPegi)
}

export function devicePegiAccessLabel(
  isAdmin: boolean,
  maxPegi: number | null | undefined,
): string {
  if (isAdmin) {
    return 'Admin, no limit'
  }
  return pegiLimitOptionLabel(maxPegi ?? null)
}

export function pegiSelectValue(maxPegi: number | null | undefined): string {
  if (maxPegi == null) {
    return 'none'
  }
  return String(maxPegi)
}

export function pegiFromSelectValue(value: string): number | null {
  if (value === 'none') {
    return null
  }
  const parsed = Number.parseInt(value, 10)
  if (!Number.isFinite(parsed)) {
    return null
  }
  return parsed
}