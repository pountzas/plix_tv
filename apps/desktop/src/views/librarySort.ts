import type { MovieSort } from './movieBrowse'

export function isMovieSort(value: string): value is MovieSort {
  return (
    value === 'title-asc' ||
    value === 'title-desc' ||
    value === 'year-desc' ||
    value === 'year-asc'
  )
}

export function sortLabel(sort: MovieSort): string {
  switch (sort) {
    case 'title-asc':
      return 'Title A–Z'
    case 'title-desc':
      return 'Title Z–A'
    case 'year-desc':
      return 'Year (newest)'
    case 'year-asc':
      return 'Year (oldest)'
    default: {
      const _exhaustive: never = sort
      return _exhaustive
    }
  }
}