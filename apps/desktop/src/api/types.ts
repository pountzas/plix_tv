export type LibraryKindDto =
  | 'movies'
  | 'tv'
  | 'music'
  | 'memories'
  | 'greekFreeTv'

export type GreekFreeTvChannelId =
  | 'mega'
  | 'open'
  | 'alpha'
  | 'star'
  | 'skai'
  | 'ant1'
  | 'ertflix'

export type LastScanDto = {
  filesSeen: number
  moviesUpserted: number
  episodesUpserted: number
  tracksUpserted: number
  finishedAt: string
}

export type MemoryItemDto = {
  id: string
  libraryId: string
  path: string
  mediaKind: 'photo' | 'video'
  takenAt?: string
  width?: number
  height?: number
  durationMs?: number
}

export type LibraryDto = {
  id: string
  name: string
  kind: LibraryKindDto
  path: string
  hidden: boolean
  enabledChannels?: string[]
  lastScan?: LastScanDto
}

export type CreateLibraryInput =
  | {
      name: string
      kind: 'movies' | 'tv' | 'music' | 'memories'
      path: string
    }
  | {
      name: string
      kind: 'greekFreeTv'
      enabledChannels: string[]
    }

export type UpdateGreekFreeTvLibraryInput = {
  name?: string
  enabledChannels: string[]
}

export type MovieDto = {
  id: string
  title: string
  year: number | null
  libraryId: string
  posterUrl?: string | null
}

export type VideoSummaryDto = {
  codec: string | null
  width: number | null
  height: number | null
}

export type AudioTrackDto = {
  index: number
  codec: string | null
  language: string | null
  channels: number | null
}

export type SubtitleTrackDto = {
  index: number
  codec: string | null
  language: string | null
}

export type MovieDetailDto = MovieDto & {
  fileName: string
  path?: string
  durationMs: number | null
  video: VideoSummaryDto | null
  audioTracks: AudioTrackDto[]
  subtitleTracks: SubtitleTrackDto[]
  progressMs: number | null
  watched: boolean
}

export type MediaVersionDto = {
  id: string
  label: string
  height: number | null
  edition?: string | null
  fileName: string
}

export type ShowDto = {
  id: string
  title: string
  libraryId: string
  posterUrl?: string | null
  seasonCount: number
  episodeCount: number
}

export type SeasonSummaryDto = {
  seasonNumber: number
  episodeCount: number
  expectedEpisodeCount: number
}

export type ShowDetailDto = ShowDto & {
  expectedEpisodeCount: number
  seasons: SeasonSummaryDto[]
  resumeEpisodeId: string | null
}

export type EpisodeDto = {
  id: string
  seasonNumber: number
  episodeNumber: number
  title: string | null
  missing: boolean
  progressMs: number
  watched: boolean
  durationMs: number | null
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
  tracksUpserted?: number
}

export type LibraryScanStateDto = 'idle' | 'scanning'

export type LibraryScanStatusDto = {
  state: LibraryScanStateDto
  filesSeen: number
  filesTotal: number
  startedAt?: string
  finishedAt?: string
  lastSummary?: ScanSummaryDto
  lastError?: string
  lastErrorAt?: string
}

export type ProgressModeDto = 'opened' | 'position'

export type GreekFreeTvChannelDto = {
  id: string
  libraryId: string
  channelId: GreekFreeTvChannelId
  title: string
  officialPageUrl: string
  posterImageId?: string
  watched: boolean
}

export type OfficialPageProgressWrite =
  | { opened: true }
  | { watched: boolean }

export type ContinueWatchingItemDto = {
  mediaId: string
  mediaKind: MediaKindDto
  title: string
  showTitle?: string
  seasonNumber?: number
  episodeNumber?: number
  positionMs?: number
  progressMode?: ProgressModeDto
  durationMs?: number | null
  posterUrl: string | null
}

export type PairingStartResponse = {
  pin: string
  expiresAt: string
}

export type DeviceKindDto = 'phone' | 'tv' | 'desktop'

export type DeviceDto = {
  id: string
  name: string
  kind: DeviceKindDto
  lastSeenAt?: number | null
  isAdmin: boolean
  maxPegi?: number | null
}

export type ServerInfoDto = {
  name: string
  version: string
  apiVersion: string
}

export type WatchProviderDto = {
  providerId: number
  name: string
  logoUrl: string | null
  monetization: 'flatrate' | 'ads' | 'free'
  displayPriority: number
}

export type WatchProvidersDto = {
  region: string
  tmdbWatchUrl?: string | null
  justwatchUrl?: string | null
  fetchedAt?: string | null
  providers: WatchProviderDto[]
}

export type PlixClient = {
  listLibraries: (region?: string) => Promise<LibraryDto[]>
  createLibrary: (input: CreateLibraryInput) => Promise<LibraryDto>
  updateGreekFreeTvLibrary: (
    libraryId: string,
    input: UpdateGreekFreeTvLibraryInput,
  ) => Promise<LibraryDto>
  deleteLibrary: (libraryId: string) => Promise<void>
  patchLibrary: (
    libraryId: string,
    input: { hidden: boolean },
  ) => Promise<LibraryDto>
  listMovies: () => Promise<MovieDto[]>
  getMovie: (movieId: string) => Promise<MovieDetailDto>
  listMovieVersions: (movieId: string) => Promise<MediaVersionDto[]>
  listShows: () => Promise<ShowDto[]>
  getShow: (showId: string) => Promise<ShowDetailDto>
  listShowEpisodes: (showId: string) => Promise<EpisodeDto[]>
  listArtists: () => Promise<ArtistDto[]>
  listAlbums: () => Promise<AlbumDto[]>
  listTracks: () => Promise<TrackDto[]>
  listMemories: () => Promise<MemoryItemDto[]>
  createPlaybackSession: (
    input: PlaybackSessionRequest,
  ) => Promise<PlaybackSessionResponse>
  scanLibrary: (libraryId: string) => Promise<ScanSummaryDto>
  getLibraryScanStatus: (libraryId: string) => Promise<LibraryScanStatusDto>
  getContinueWatching: () => Promise<ContinueWatchingItemDto[]>
  startPairing: () => Promise<PairingStartResponse>
  checkHealth: () => Promise<boolean>
  listDevices: () => Promise<DeviceDto[]>
  patchDeviceAdmin: (deviceId: string, isAdmin: boolean) => Promise<void>
  patchDeviceParentalLimit: (
    deviceId: string,
    maxPegi: number | null,
  ) => Promise<void>
  deleteDevice: (deviceId: string) => Promise<void>
  getServerInfo: () => Promise<ServerInfoDto>
  getMovieWatchProviders: (
    movieId: string,
    region?: string,
  ) => Promise<WatchProvidersDto>
  getShowWatchProviders: (
    showId: string,
    region?: string,
  ) => Promise<WatchProvidersDto>
  listGreekFreeTvChannels: (
    region?: string,
  ) => Promise<GreekFreeTvChannelDto[]>
  putOfficialPageProgress: (
    mediaId: string,
    body: OfficialPageProgressWrite,
  ) => Promise<void>
}
