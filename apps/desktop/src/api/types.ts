export type LibraryKindDto = 'movies' | 'tv' | 'music'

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
  posterUrl?: string | null
}

export type ShowDto = {
  id: string
  title: string
  libraryId: string
  posterUrl?: string | null
  seasonCount: number
  episodeCount: number
}

export type ArtistDto = {
  id: string
  name: string
}

export type AlbumDto = {
  id: string
  artistId: string
  name: string
}

export type TrackDto = {
  id: string
  libraryId: string
  artistId: string
  albumId: string
  title: string
  trackNumber: number | null
  path: string
}

export type MediaKindDto = 'movie' | 'episode'

export type PlaybackSessionRequest = {
  mediaId: string
  mediaKind: MediaKindDto
}

export type PlaybackModeDto = 'direct_play' | 'remux' | 'transcode' | 'unavailable'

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
  listShows: () => Promise<ShowDto[]>
  listArtists: () => Promise<ArtistDto[]>
  listAlbums: () => Promise<AlbumDto[]>
  listTracks: () => Promise<TrackDto[]>
  createPlaybackSession: (
    input: PlaybackSessionRequest,
  ) => Promise<PlaybackSessionResponse>
  scanLibrary: (libraryId: string) => Promise<ScanSummaryDto>
  startPairing: () => Promise<PairingStartResponse>
  checkHealth: () => Promise<boolean>
}
