import type { LibraryKindDto, ScanSummaryDto } from '../api/types'

export function libraryKindLabel(kind: LibraryKindDto): string {
  switch (kind) {
    case 'movies':
      return 'Movies'
    case 'tv':
      return 'TV shows'
    case 'music':
      return 'Music'
    default: {
      const unhandled: never = kind
      return unhandled
    }
  }
}

export function formatLastScanLine(
  summary: ScanSummaryDto,
  kind: LibraryKindDto,
): string {
  const parts = [`${summary.filesSeen} files seen`]
  if (kind === 'music') {
    parts.push(`${summary.tracksUpserted ?? 0} tracks`)
  } else {
    parts.push(`${summary.moviesUpserted} movies`)
    parts.push(`${summary.episodesUpserted} episodes`)
  }
  return `Last scan: ${parts.join(' · ')}`
}

export function scanToastMessage(
  libraryName: string,
  kind: LibraryKindDto,
  summary: ScanSummaryDto,
): string {
  const headline =
    kind === 'movies'
      ? 'Films scanned'
      : kind === 'tv'
        ? 'TV shows scanned'
        : 'Music scanned'
  return `${headline} · ${libraryName} · ${formatLastScanLine(summary, kind)}`
}