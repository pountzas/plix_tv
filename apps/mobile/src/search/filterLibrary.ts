import type { MovieDto, ShowDto } from '../api/types'

export type SearchResultKind = 'movie' | 'show'

export type SearchLibraryItem = {
  kind: SearchResultKind
  id: string
  title: string
  year: number | null
  posterUrl?: string | null
  seasonCount?: number
  episodeCount?: number
}

export type SearchChip = 'all' | 'movies' | 'shows'

const DIACRITICS = /[\u0300-\u036f]/g

export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .trim()
    .toLowerCase()
}

function titleMatches(query: string, title: string): boolean {
  const needle = normalizeForSearch(query)
  if (needle === '') {
    return true
  }
  return normalizeForSearch(title).includes(needle)
}

function movieToItem(movie: MovieDto): SearchLibraryItem {
  return {
    kind: 'movie',
    id: movie.id,
    title: movie.title,
    year: movie.year,
    posterUrl: movie.posterUrl,
  }
}

function showToItem(show: ShowDto): SearchLibraryItem {
  return {
    kind: 'show',
    id: show.id,
    title: show.title,
    year: null,
    posterUrl: show.posterUrl,
    seasonCount: show.seasonCount,
    episodeCount: show.episodeCount,
  }
}

export function filterLibrary(
  query: string,
  movies: MovieDto[],
  shows: ShowDto[],
): SearchLibraryItem[] {
  const items: SearchLibraryItem[] = []
  for (const movie of movies) {
    if (titleMatches(query, movie.title)) {
      items.push(movieToItem(movie))
    }
  }
  for (const show of shows) {
    if (titleMatches(query, show.title)) {
      items.push(showToItem(show))
    }
  }
  return items
}

export function searchChipCounts(
  results: SearchLibraryItem[],
): { all: number; movies: number; shows: number } {
  let movies = 0
  let shows = 0
  for (const row of results) {
    if (row.kind === 'movie') {
      movies += 1
    } else {
      shows += 1
    }
  }
  return { all: results.length, movies, shows }
}

export function applySearchChip(
  results: SearchLibraryItem[],
  chip: SearchChip,
): SearchLibraryItem[] {
  if (chip === 'all') {
    return results
  }
  if (chip === 'movies') {
    return results.filter((row) => row.kind === 'movie')
  }
  return results.filter((row) => row.kind === 'show')
}