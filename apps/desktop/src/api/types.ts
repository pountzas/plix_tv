export type LibraryKindDto = 'movies' | 'tv'

export type LibraryDto = {
  id: string
  name: string
  kind: LibraryKindDto
  path: string
}

export type MovieDto = {
  id: string
  title: string
  year: number | null
  libraryId: string
}

export type MediaKindDto = 'movie' | 'episode'

export type PlaybackSessionRequest = {
  mediaId: string
  mediaKind: MediaKindDto
}

export type PlaybackModeDto = 'direct_play' | 'unavailable'

export type PlaybackSessionResponse = {
  mode: PlaybackModeDto
  url: string | null
  reason: string | null
}

export type ScanSummaryDto = {
  filesSeen: number
  moviesUpserted: number
  episodesUpserted: number
}

export type PairingStartResponse = {
  pin: string
  expiresAt: string
}

export type PlixClient = {
  listLibraries: () => Promise<LibraryDto[]>
  createLibrary: (input: {
    name: string
    kind: LibraryKindDto
    path: string
  }) => Promise<LibraryDto>
  listMovies: () => Promise<MovieDto[]>
  createPlaybackSession: (
    input: PlaybackSessionRequest,
  ) => Promise<PlaybackSessionResponse>
  scanLibrary: (libraryId: string) => Promise<ScanSummaryDto>
  startPairing: () => Promise<PairingStartResponse>
}
