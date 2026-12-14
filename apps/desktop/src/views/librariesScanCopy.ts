import type {
  LibraryKindDto,
  LibraryScanStatusDto,
  ScanSummaryDto,
} from '../api/types'

export function libraryKindLabel(kind: LibraryKindDto): string {
  switch (kind) {
    case 'movies':
      return 'Movies'
    case 'tv':
      return 'TV shows'
    case 'music':
      return 'Music'
    case 'memories':
      return 'Memories'
    default: {
      const unhandled: never = kind
      return unhandled
    }
  }
}

export function formatScanProgressLine(
  filesSeen: number,
  filesTotal: number,
): string {
  return `Scanning: ${filesSeen} / ${filesTotal} files`
}

export function formatScanProgressLabel(
  status: LibraryScanStatusDto | undefined,
): string {
  if (status?.state === 'scanning' && status.filesTotal > 0) {
    return formatScanProgressLine(status.filesSeen, status.filesTotal)
  }
  return 'Scanning…'
}

export function formatLastScanLine(
  summary: ScanSummaryDto,
  kind: LibraryKindDto,
): string {
  const parts = [`${summary.filesSeen} files seen`]
  if (kind === 'music') {
    parts.push(`${summary.tracksUpserted ?? 0} tracks`)
  } else if (kind === 'memories') {
    parts.push(`${summary.filesSeen} items`)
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
        : kind === 'memories'
          ? 'Memories scanned'
          : 'Music scanned'
  return `${headline} · ${libraryName} · ${formatLastScanLine(summary, kind)}`
}