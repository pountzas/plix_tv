// fallow-ignore-next-line unused-type -- OpenAPI enum; referenced structurally by LibraryDto.kind
export type LibraryKindDto = 'movies' | 'tv' | 'music' | 'memories'

export type MemoryItemDto = {
  id: string
  libraryId: string
  path: string
  mediaKind: 'photo' | 'video'
  takenAt?: string | null
  width?: number | null
  height?: number | null
  durationMs?: number | null
}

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

export type VideoSummaryDto = {
  codec?: string | null
  width?: number | null
  height?: number | null
}

export type AudioTrackDto = {
  index: number
  codec?: string | null
  language?: string | null
  channels?: number | null
}

export type SubtitleTrackDto = {
  index: number
  codec?: string | null
  language?: string | null
}

export type MovieDetailDto = MovieDto & {
  fileName: string
  path?: string
  durationMs: number | null
  video?: VideoSummaryDto | null
  audioTracks: AudioTrackDto[]
  subtitleTracks: SubtitleTrackDto[]
  progressMs: number | null
  watched: boolean
}

export type ShowDto = {
  id: string
  title: string
  libraryId: string
  posterUrl?: string | null
  seasonCount?: number
  episodeCount?: number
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

type WatchProviderMonetizationDto = 'flatrate' | 'ads' | 'free'

export type WatchProviderDto = {
  providerId: number
  name: string
  logoUrl?: string | null
  monetization: WatchProviderMonetizationDto
  displayPriority: number
}

export type WatchProvidersDto = {
  region: string
  providers: WatchProviderDto[]
  tmdbWatchUrl?: string | null
  justwatchUrl?: string | null
  fetchedAt?: string | null
}

export type ProgressModeDto = 'opened' | 'position'

export type GreekFreeTvChannelId =
  | 'mega'
  | 'open'
  | 'alpha'
  | 'star'
  | 'skai'
  | 'ant1'
  | 'ertflix'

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

export type ClientCapabilities = {
  video: string[]
  audio: string[]
  containers: string[]
  maxWidth?: number | null
  hdr?: string[]
  hwAccel?: string | null
}

export type PlaybackSessionRequest = {
  mediaId: string
  mediaKind: MediaKindDto
  targetDeviceId?: string
  clientCapabilities?: ClientCapabilities | null
}

export type MediaVersionDto = {
  id: string
  label: string
  height: number | null
  edition?: string | null
  fileName: string
}

export type PlaybackModeDto = 'direct_play' | 'unavailable' | 'transcode' | 'remux'

export type PlaybackSessionResponse = {
  mode: PlaybackModeDto
  url: string | null
  reason: string | null
  sessionId?: string | null
  videoHeight?: number | null
  videoEncoder?: string | null
}

export type DeviceDto = {
  id: string
  name: string
  kind: DeviceKindDto
  capabilities?: ClientCapabilities | null
  isAdmin?: boolean
  maxPegi?: number | null
}

export type PlaybackCommand =
  | { type: 'Pause' }
  | { type: 'Resume' }
  | { type: 'Stop' }
  | { type: 'Seek'; positionMs: number }

export type DeviceKindDto = 'phone' | 'tv' | 'desktop'

export type PairingCompleteResponse = {
  deviceId: string
  token: string
  certSha256?: string
}

export type PairingStartResponse = {
  pin: string
  expiresAt: string
}

export type ServerInfoDto = {
  name: string
  version: string
  apiVersion: string
}

export type HealthProbeResult = {
  online: boolean
  latencyMs: number | null
}

export class PlixHttpError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`HTTP ${status}`)
    this.name = 'PlixHttpError'
    this.status = status
  }
}

export type PlixClient = {
  completePairing: (input: {
    pin: string
    deviceName: string
    deviceKind: DeviceKindDto
  }) => Promise<PairingCompleteResponse>
  startPairing: () => Promise<PairingStartResponse>
  listLibraries: () => Promise<LibraryDto[]>
  listMovies: () => Promise<MovieDto[]>
  getMovie: (movieId: string) => Promise<MovieDetailDto>
  listMovieVersions: (movieId: string) => Promise<MediaVersionDto[]>
  listEpisodeVersions: (episodeId: string) => Promise<MediaVersionDto[]>
  getMovieWatchProviders: (
    movieId: string,
    region: string,
  ) => Promise<WatchProvidersDto>
  listShows: () => Promise<ShowDto[]>
  getShow: (showId: string) => Promise<ShowDetailDto>
  getShowWatchProviders: (
    showId: string,
    region: string,
  ) => Promise<WatchProvidersDto>
  listShowEpisodes: (showId: string) => Promise<EpisodeDto[]>
  listTracks: () => Promise<TrackDto[]>
  listMemories: () => Promise<MemoryItemDto[]>
  getContinueWatching: () => Promise<ContinueWatchingItemDto[]>
  createPlaybackSession: (
    input: PlaybackSessionRequest,
  ) => Promise<PlaybackSessionResponse>
  listDevices: () => Promise<DeviceDto[]>
  patchDeviceParentalLimit: (
    deviceId: string,
    maxPegi: number | null,
  ) => Promise<void>
  deleteDevice: (deviceId: string) => Promise<void>
  getServerInfo: () => Promise<ServerInfoDto>
  probeServerHealth: () => Promise<HealthProbeResult>
  sendPlaybackCommand: (
    sessionId: string,
    command: PlaybackCommand,
  ) => Promise<void>
  deletePlaybackSession: (sessionId: string) => Promise<void>
  putProgress: (mediaId: string, positionMs: number) => Promise<void>
  putOfficialPageProgress: (
    mediaId: string,
    body: OfficialPageProgressWrite,
  ) => Promise<void>
  listGreekFreeTvChannels: (
    region?: string,
  ) => Promise<GreekFreeTvChannelDto[]>
  getProgress: (mediaId: string) => Promise<number | null>
  getSessionPosition: (sessionId: string) => Promise<number | null>
}
