export type WatchRegionOption = {
  code: string
  name: string
}

/** Matches Paper frame TW-0 / SC-0 region list. */
export const SETTINGS_WATCH_REGIONS: WatchRegionOption[] = [
  { code: 'GR', name: 'Greece' },
  { code: 'CY', name: 'Cyprus' },
  { code: 'DE', name: 'Germany' },
  { code: 'IT', name: 'Italy' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'US', name: 'United States' },
]

export function watchRegionDisplayName(code: string): string | undefined {
  return SETTINGS_WATCH_REGIONS.find((entry) => entry.code === code)?.name
}

export function filterWatchRegions(
  query: string,
  regions: readonly WatchRegionOption[] = SETTINGS_WATCH_REGIONS,
): WatchRegionOption[] {
  const normalized = query.trim().toLowerCase()
  if (normalized === '') {
    return [...regions]
  }
  return regions.filter(
    (entry) =>
      entry.code.toLowerCase().includes(normalized) ||
      entry.name.toLowerCase().includes(normalized),
  )
}