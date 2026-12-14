import type { MemoryItemDto } from '../api/types'

export type MemoryMediaFilter = 'all' | 'photo' | 'video'

type MemoryMonthGroup = {
  key: string
  label: string
  items: MemoryItemDto[]
}

function monthKeyFromTakenAt(takenAt: string | undefined): string {
  if (takenAt == null || takenAt.trim() === '') {
    return 'unknown'
  }
  const date = new Date(takenAt)
  if (Number.isNaN(date.getTime())) {
    return 'unknown'
  }
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

function monthLabelFromKey(key: string): string {
  if (key === 'unknown') {
    return 'Unknown date'
  }
  const [yearText, monthText] = key.split('-')
  const year = Number(yearText)
  const month = Number(monthText)
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return 'Unknown date'
  }
  const date = new Date(Date.UTC(year, month - 1, 1))
  return date.toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function memoryItemFileName(path: string): string {
  const normalized = path.replace(/\\/g, '/')
  const parts = normalized.split('/')
  return parts[parts.length - 1] ?? path
}

export function memoryTileLabel(item: MemoryItemDto): string {
  const fileName = memoryItemFileName(item.path)
  const kindLabel = item.mediaKind === 'photo' ? 'Photo' : 'Video'
  return `${kindLabel} ${fileName}`
}

export function filterMemoriesByKind(
  items: MemoryItemDto[],
  filter: MemoryMediaFilter,
): MemoryItemDto[] {
  if (filter === 'all') {
    return items
  }
  return items.filter((item) => item.mediaKind === filter)
}

export function groupMemoriesByMonth(
  items: MemoryItemDto[],
): MemoryMonthGroup[] {
  const groups: MemoryMonthGroup[] = []
  for (const item of items) {
    const key = monthKeyFromTakenAt(item.takenAt)
    const last = groups.at(-1)
    if (last?.key === key) {
      last.items.push(item)
      continue
    }
    groups.push({
      key,
      label: monthLabelFromKey(key),
      items: [item],
    })
  }
  return groups
}

export function memoryItemStreamPath(id: string): string {
  return `/stream/${encodeURIComponent(id)}`
}

const MEMORY_THUMBNAIL_SIZE = 256

export function memoryItemThumbnailPath(id: string): string {
  return `/thumbnails/${encodeURIComponent(id)}?size=${MEMORY_THUMBNAIL_SIZE}`
}