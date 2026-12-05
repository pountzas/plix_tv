import type { ShowDto } from '../api/types'

export function showTitleInitials(title: string): string {
  const words = title.trim().split(/\s+/).filter((word) => word.length > 0)
  if (words.length === 0) {
    return '?'
  }
  if (words.length === 1) {
    return words[0].slice(0, 1).toUpperCase()
  }
  return `${words[0].slice(0, 1)}${words[1].slice(0, 1)}`.toUpperCase()
}

export function browseShows(shows: ShowDto[], search: string): ShowDto[] {
  const needle = search.trim().toLowerCase()
  const filtered =
    needle === ''
      ? shows
      : shows.filter((show) => show.title.toLowerCase().includes(needle))
  return [...filtered].sort((left, right) =>
    left.title.localeCompare(right.title, undefined, { sensitivity: 'base' }),
  )
}

export function formatSeasonCount(seasonCount: number): string {
  return seasonCount === 1 ? '1 season' : `${seasonCount} seasons`
}