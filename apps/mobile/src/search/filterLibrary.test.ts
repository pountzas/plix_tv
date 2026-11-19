import { expect, test } from 'vitest'
import type { MovieDto, ShowDto } from '../api/types'
import {
  applySearchChip,
  filterLibrary,
  normalizeForSearch,
  searchChipCounts,
} from './filterLibrary'

const movies: MovieDto[] = [
  { id: 'm-heat', title: 'Heat', year: 1995, libraryId: 'lib-m' },
  { id: 'm-shogun', title: 'Shōgun', year: 1980, libraryId: 'lib-m' },
]

const shows: ShowDto[] = [
  {
    id: 's-bear',
    title: 'The Bear',
    libraryId: 'lib-tv',
    seasonCount: 3,
    episodeCount: 28,
  },
  {
    id: 's-heat',
    title: 'Heat Vision and Jack',
    libraryId: 'lib-tv',
    seasonCount: 1,
    episodeCount: 1,
  },
]

test('normalizeForSearch folds case and diacritics', () => {
  expect(normalizeForSearch('Shōgun')).toBe('shogun')
  expect(normalizeForSearch('  HeAt  ')).toBe('heat')
})

test('filterLibrary returns movies and shows when query is empty', () => {
  expect(filterLibrary('', movies, shows)).toEqual([
    { kind: 'movie', id: 'm-heat', title: 'Heat', year: 1995 },
    { kind: 'movie', id: 'm-shogun', title: 'Shōgun', year: 1980 },
    {
      kind: 'show',
      id: 's-bear',
      title: 'The Bear',
      year: null,
      seasonCount: 3,
      episodeCount: 28,
    },
    {
      kind: 'show',
      id: 's-heat',
      title: 'Heat Vision and Jack',
      year: null,
      seasonCount: 1,
      episodeCount: 1,
    },
  ])
})

test('filterLibrary matches titles case- and diacritic-insensitively', () => {
  expect(filterLibrary('shogun', movies, shows)).toEqual([
    { kind: 'movie', id: 'm-shogun', title: 'Shōgun', year: 1980 },
  ])
  expect(filterLibrary('heat', movies, shows).map((row) => row.id)).toEqual([
    'm-heat',
    's-heat',
  ])
})

test('searchChipCounts and applySearchChip filter by kind', () => {
  const results = filterLibrary('heat', movies, shows)
  expect(searchChipCounts(results)).toEqual({ all: 2, movies: 1, shows: 1 })
  expect(applySearchChip(results, 'movies')).toEqual([
    { kind: 'movie', id: 'm-heat', title: 'Heat', year: 1995 },
  ])
  expect(applySearchChip(results, 'shows')).toEqual([
    {
      kind: 'show',
      id: 's-heat',
      title: 'Heat Vision and Jack',
      year: null,
      seasonCount: 1,
      episodeCount: 1,
    },
  ])
})