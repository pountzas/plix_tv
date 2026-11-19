import type { SearchResultKind } from './filterLibrary'

export function noMatchesMessage(query: string): string {
  return `No matches for '${query.trim()}'`
}

export function movieSearchSubtitle(year: number | null): string {
  if (year !== null) {
    return `${year} · Movies`
  }
  return 'Movies'
}

export function showSearchSubtitle(
  seasonCount: number | undefined,
  episodeCount: number | undefined,
): string {
  if (seasonCount !== undefined && episodeCount !== undefined) {
    const seasonLabel = seasonCount === 1 ? 'season' : 'seasons'
    const episodeLabel = episodeCount === 1 ? 'episode' : 'episodes'
    return `${seasonCount} ${seasonLabel} · ${episodeCount} ${episodeLabel}`
  }
  return 'TV Shows'
}

export function kindTagLabel(kind: SearchResultKind): string {
  return kind === 'movie' ? 'Movie' : 'Show'
}

export function searchChipLabel(
  chip: 'all' | 'movies' | 'shows',
  count: number,
): string {
  const base =
    chip === 'all' ? 'All' : chip === 'movies' ? 'Movies' : 'TV Shows'
  return `${base} · ${count}`
}