import { expect, test } from 'vitest'
import type { LibraryDto, MemoryItemDto } from '../api/types'
import {
  filterMemoriesByLibrary,
  formatMemoryVideoDuration,
  memoriesLibraries,
  memoriesLoadingCopy,
  memoriesMonthSections,
  memoryMonthKey,
  memoryPlayTitle,
  memoryStreamSource,
  memoryThumbnailSource,
  monthSectionHeading,
} from './memoriesBrowse'

const pairing = { baseUrl: 'http://192.168.1.5:32400', token: 'secret' }

const photo: MemoryItemDto = {
  id: 'mem-holiday',
  libraryId: 'lib-mem',
  path: '/photos/holiday.jpg',
  mediaKind: 'photo',
  takenAt: '2026-11-28T14:30:00Z',
}

const video: MemoryItemDto = {
  id: 'mem-clip',
  libraryId: 'lib-mem',
  path: '/photos/clip.mp4',
  mediaKind: 'video',
  takenAt: '2026-11-15T10:00:00Z',
  durationMs: 12_000,
}

test('memoryStreamSource points at the authenticated stream URL', () => {
  expect(memoryStreamSource('mem-holiday', pairing)).toEqual({
    uri: 'http://192.168.1.5:32400/stream/mem-holiday',
    headers: { Authorization: 'Bearer secret' },
  })
})

test('memoryThumbnailSource points at the authenticated thumbnail URL', () => {
  expect(memoryThumbnailSource('mem-holiday', pairing)).toEqual({
    uri: 'http://192.168.1.5:32400/thumbnails/mem-holiday?size=256',
    headers: { Authorization: 'Bearer secret' },
  })
})

test('memoryMonthKey groups by calendar month in UTC', () => {
  expect(memoryMonthKey('2026-11-28T14:30:00Z')).toBe('2026-11')
  expect(memoryMonthKey(null)).toBe('unknown')
})

test('monthSectionHeading formats month and year', () => {
  expect(monthSectionHeading('2026-11')).toBe('November 2026')
  expect(monthSectionHeading('unknown')).toBe('Unknown date')
})

test('memoriesMonthSections keeps API order within each month', () => {
  const newerInNovember: MemoryItemDto = {
    ...photo,
    id: 'mem-new',
    takenAt: '2026-11-29T08:00:00Z',
  }
  expect(memoriesMonthSections([newerInNovember, photo, video])).toEqual([
    {
      monthKey: '2026-11',
      heading: 'November 2026',
      items: [newerInNovember, photo, video],
    },
  ])
})

test('filterMemoriesByLibrary returns all items when library filter is null', () => {
  const otherLib: MemoryItemDto = { ...photo, id: 'mem-b', libraryId: 'lib-other' }
  expect(filterMemoriesByLibrary([photo, otherLib], null)).toEqual([photo, otherLib])
  expect(filterMemoriesByLibrary([photo, otherLib], 'lib-mem')).toEqual([photo])
})

test('memoriesLibraries keeps only memories kind', () => {
  const libraries: LibraryDto[] = [
    { id: 'lib-m', name: 'Movies', kind: 'movies', path: 'C:/Movies' },
    { id: 'lib-mem', name: 'Trips', kind: 'memories', path: 'C:/Photos' },
  ]
  expect(memoriesLibraries(libraries)).toEqual([libraries[1]])
})

test('memoryPlayTitle prefers takenAt date for accessibility', () => {
  expect(memoryPlayTitle(video)).toMatch(/November 15, 2026/)
})

test('memoriesLoadingCopy describes the browse fetch', () => {
  expect(memoriesLoadingCopy()).toBe('Loading memories…')
})

test('formatMemoryVideoDuration formats mm:ss', () => {
  expect(formatMemoryVideoDuration(12_000)).toBe('0:12')
  expect(formatMemoryVideoDuration(125_000)).toBe('2:05')
  expect(formatMemoryVideoDuration(null)).toBe('')
})