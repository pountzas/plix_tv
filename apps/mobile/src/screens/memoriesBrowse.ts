import type { LibraryDto, MemoryItemDto } from '../api/types'

type MemoriesMonthSection = {
  monthKey: string
  heading: string
  items: MemoryItemDto[]
}

export function memoriesLoadingCopy(): string {
  return 'Loading memories…'
}

export function memoriesEmptyCopy(): { title: string; body: string } {
  return {
    title: 'No memories yet',
    body: 'Add a Memories folder in Plix on your PC, then scan your libraries.',
  }
}

const MEMORY_THUMBNAIL_SIZE = 256

export function memoryStreamSource(
  memoryId: string,
  pairing: { baseUrl: string; token: string },
): { uri: string; headers: { Authorization: string } } {
  const base = pairing.baseUrl.replace(/\/$/, '')
  const id = encodeURIComponent(memoryId)
  return {
    uri: `${base}/stream/${id}`,
    headers: { Authorization: `Bearer ${pairing.token}` },
  }
}

export function memoryThumbnailSource(
  memoryId: string,
  pairing: { baseUrl: string; token: string },
): { uri: string; headers: { Authorization: string } } {
  const base = pairing.baseUrl.replace(/\/$/, '')
  const id = encodeURIComponent(memoryId)
  return {
    uri: `${base}/thumbnails/${id}?size=${MEMORY_THUMBNAIL_SIZE}`,
    headers: { Authorization: `Bearer ${pairing.token}` },
  }
}

export function formatMemoryVideoDuration(
  durationMs: number | null | undefined,
): string {
  if (durationMs === null || durationMs === undefined || durationMs <= 0) {
    return ''
  }
  const totalSeconds = Math.floor(durationMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function memoryMonthKey(takenAt: string | null | undefined): string {
  if (typeof takenAt === 'string' && takenAt.trim() !== '') {
    const date = new Date(takenAt)
    if (!Number.isNaN(date.getTime())) {
      const year = date.getUTCFullYear()
      const month = String(date.getUTCMonth() + 1).padStart(2, '0')
      return `${year}-${month}`
    }
  }
  return 'unknown'
}

export function monthSectionHeading(monthKey: string): string {
  if (monthKey === 'unknown') {
    return 'Unknown date'
  }
  const parts = monthKey.split('-')
  if (parts.length !== 2) {
    return monthKey
  }
  const year = Number(parts[0])
  const month = Number(parts[1])
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return monthKey
  }
  const date = new Date(Date.UTC(year, month - 1, 1))
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function memoriesMonthSections(items: MemoryItemDto[]): MemoriesMonthSection[] {
  const sections: MemoriesMonthSection[] = []
  for (const item of items) {
    const monthKey = memoryMonthKey(item.takenAt)
    const last = sections.at(-1)
    if (last?.monthKey === monthKey) {
      last.items.push(item)
      continue
    }
    sections.push({
      monthKey,
      heading: monthSectionHeading(monthKey),
      items: [item],
    })
  }
  return sections
}

export function filterMemoriesByLibrary(
  items: MemoryItemDto[],
  libraryId: string | null,
): MemoryItemDto[] {
  if (libraryId === null) {
    return items
  }
  return items.filter((item) => item.libraryId === libraryId)
}

export function memoriesLibraries(libraries: LibraryDto[]): LibraryDto[] {
  return libraries.filter((library) => library.kind === 'memories')
}

export function memoryPlayTitle(item: MemoryItemDto): string {
  if (typeof item.takenAt === 'string' && item.takenAt.trim() !== '') {
    const date = new Date(item.takenAt)
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat('en-US', {
        dateStyle: 'long',
        timeZone: 'UTC',
      }).format(date)
    }
  }
  if (item.mediaKind === 'video') {
    return 'Video'
  }
  return 'Photo'
}