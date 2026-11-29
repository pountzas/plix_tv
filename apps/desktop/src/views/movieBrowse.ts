import type { ContinueWatchingItemDto, MovieDto } from '../api/types'

export type MovieSort = 'title-asc' | 'title-desc' | 'year-desc' | 'year-asc'

export function browseMovies(
  movies: MovieDto[],
  search: string,
  sort: MovieSort,
): MovieDto[] {
  const needle = search.trim().toLowerCase()
  const filtered =
    needle === ''
      ? movies
      : movies.filter((movie) => movie.title.toLowerCase().includes(needle))

  const sorted = [...filtered].sort((left, right) => {
    switch (sort) {
      case 'title-asc':
        return left.title.localeCompare(right.title, undefined, {
          sensitivity: 'base',
        })
      case 'title-desc':
        return right.title.localeCompare(left.title, undefined, {
          sensitivity: 'base',
        })
      case 'year-desc': {
        const leftYear = left.year ?? Number.NEGATIVE_INFINITY
        const rightYear = right.year ?? Number.NEGATIVE_INFINITY
        if (leftYear !== rightYear) {
          return rightYear - leftYear
        }
        return left.title.localeCompare(right.title, undefined, {
          sensitivity: 'base',
        })
      }
      case 'year-asc': {
        const leftYear = left.year ?? Number.POSITIVE_INFINITY
        const rightYear = right.year ?? Number.POSITIVE_INFINITY
        if (leftYear !== rightYear) {
          return leftYear - rightYear
        }
        return left.title.localeCompare(right.title, undefined, {
          sensitivity: 'base',
        })
      }
      default: {
        const _exhaustive: never = sort
        return _exhaustive
      }
    }
  })

  return sorted
}

export function formatResumeClock(positionMs: number): string {
  const totalSec = Math.floor(positionMs / 1000)
  const hours = Math.floor(totalSec / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`
  }
  return `${minutes}:${pad(seconds)}`
}

export function continueWatchingLabel(
  item: ContinueWatchingItemDto,
  movieYearById: ReadonlyMap<string, number | null>,
): string {
  if (item.mediaKind === 'episode') {
    const show = item.showTitle ?? item.title
    const season = item.seasonNumber ?? 0
    const episode = item.episodeNumber ?? 0
    return `${show} · S${season} E${episode}`
  }
  const year = movieYearById.get(item.mediaId)
  const yearPart = year != null ? ` · ${year}` : ''
  return `${item.title}${yearPart} · resume ${formatResumeClock(item.positionMs)}`
}