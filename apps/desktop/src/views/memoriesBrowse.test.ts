import { describe, expect, it } from 'vitest'
import type { MemoryItemDto } from '../api/types'
import {
  filterMemoriesByKind,
  groupMemoriesByMonth,
  memoryItemStreamPath,
  memoryItemThumbnailPath,
} from './memoriesBrowse'

const sampleMemories: MemoryItemDto[] = [
  {
    id: 'mem-video',
    libraryId: 'lib-1',
    path: '/photos/jan.mp4',
    mediaKind: 'video',
    takenAt: '2024-01-15T12:00:00Z',
  },
  {
    id: 'mem-photo',
    libraryId: 'lib-1',
    path: '/photos/jan.jpg',
    mediaKind: 'photo',
    takenAt: '2024-01-10T08:00:00Z',
  },
  {
    id: 'mem-old',
    libraryId: 'lib-1',
    path: '/photos/dec.jpg',
    mediaKind: 'photo',
    takenAt: '2023-12-01T00:00:00Z',
  },
]

describe('memoriesBrowse', () => {
  it('filterMemoriesByKind keeps all items for the all filter', () => {
    expect(filterMemoriesByKind(sampleMemories, 'all')).toHaveLength(3)
  })

  it('filterMemoriesByKind limits to photos or videos', () => {
    expect(
      filterMemoriesByKind(sampleMemories, 'photo').map((item) => item.id),
    ).toEqual(['mem-photo', 'mem-old'])
    expect(
      filterMemoriesByKind(sampleMemories, 'video').map((item) => item.id),
    ).toEqual(['mem-video'])
  })

  it('groupMemoriesByMonth splits items by takenAt month', () => {
    const groups = groupMemoriesByMonth(sampleMemories)
    expect(groups.map((group) => group.label)).toEqual([
      'January 2024',
      'December 2023',
    ])
    expect(groups[0]?.items.map((item) => item.id)).toEqual([
      'mem-video',
      'mem-photo',
    ])
  })

  it('memoryItemStreamPath URL-encodes memory ids for stream paths', () => {
    expect(memoryItemStreamPath('memory:lib-1:/pics/a b.jpg')).toBe(
      '/stream/memory%3Alib-1%3A%2Fpics%2Fa%20b.jpg',
    )
  })

  it('memoryItemThumbnailPath URL-encodes memory ids for thumbnail paths', () => {
    expect(memoryItemThumbnailPath('memory:lib-1:/pics/a b.jpg')).toBe(
      '/thumbnails/memory%3Alib-1%3A%2Fpics%2Fa%20b.jpg?size=256',
    )
  })
})