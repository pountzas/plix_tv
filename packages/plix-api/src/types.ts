export type MediaKindDto = 'movie' | 'episode'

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

export type ProgressModeDto = 'opened' | 'position'

export type EpisodeDto = {
  id: string
  seasonNumber: number
  episodeNumber: number
  title: string | null
  missing: boolean
  progressMs?: number
  progressMode?: ProgressModeDto
  watched: boolean
  durationMs: number | null
}

export type ContinueWatchingItemDto = {
  mediaId: string
  mediaKind: MediaKindDto
  title: string
  showTitle?: string
  seasonNumber?: number
  episodeNumber?: number
  positionMs?: number
  progressMode: ProgressModeDto
  durationMs?: number | null
  posterUrl: string | null
}

export type GreekFreeTvChannelDto = {
  id: string
  libraryId: string
  channelId: string
  title: string
  officialPageUrl: string
  posterImageId?: string
  watched: boolean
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

export type PlaybackModeDto = 'direct_play' | 'unavailable' | 'transcode' | 'remux'

export type PlaybackSessionResponse = {
  mode: PlaybackModeDto
  url: string | null
  reason: string | null
  sessionId?: string | null
  videoHeight?: number | null
  videoEncoder?: string | null
}

export type DeviceKindDto = 'phone' | 'tv' | 'desktop'

export type DeviceDto = {
  id: string
  name: string
  kind: DeviceKindDto
  capabilities?: ClientCapabilities | null
}

export type PairingStartResponse = {
  pin: string
  expiresAt: string
}

export type PairingCompleteRequest = {
  pin: string
  deviceName: string
  deviceKind: DeviceKindDto
}

export type PairingCompleteResponse = {
  deviceId: string
  token: string
  certSha256?: string
}

export type ServerInfoDto = {
  name: string
  version: string
  apiVersion: string
}

export type ProgressDto = {
  positionMs: number
}

export type DeviceEvent =
  | { type: 'Play'; sessionId?: string }
  | { type: 'Pause' }
  | { type: 'Resume' }
  | { type: 'Seek'; positionMs: number }
  | { type: 'Stop'; sessionId?: string }

/** Stub until media-access tickets land in openapi (#tickets). */
export type MediaAccessTicketRequest = {
  mediaId: string
  mediaKind: MediaKindDto
}

export type MediaAccessTicketResponse = {
  ticket: string
  expiresAt: string
}

export class PlixHttpError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`HTTP ${status}`)
    this.name = 'PlixHttpError'
    this.status = status
  }
}

export type PlixApiClient = {
  completePairing: (
    input: PairingCompleteRequest,
  ) => Promise<PairingCompleteResponse>
  startPairing: () => Promise<PairingStartResponse>
  serverInfo: () => Promise<ServerInfoDto>
  listMovies: () => Promise<MovieDto[]>
  listShows: () => Promise<ShowDto[]>
  getShow: (showId: string) => Promise<ShowDetailDto>
  listShowEpisodes: (showId: string) => Promise<EpisodeDto[]>
  listContinueWatching: () => Promise<ContinueWatchingItemDto[]>
  getProgress: (mediaId: string) => Promise<number | null>
  putProgress: (mediaId: string, positionMs: number) => Promise<void>
  createPlaybackSession: (
    input: PlaybackSessionRequest,
  ) => Promise<PlaybackSessionResponse>
  deletePlaybackSession: (sessionId: string) => Promise<void>
  putSessionPosition: (sessionId: string, positionMs: number) => Promise<void>
  putDeviceCapabilities: (
    deviceId: string,
    capabilities: ClientCapabilities,
  ) => Promise<void>
  listDevices: () => Promise<DeviceDto[]>
  deleteDevice: (deviceId: string) => Promise<void>
  createMediaAccessTicket: (
    input: MediaAccessTicketRequest,
  ) => Promise<MediaAccessTicketResponse>
  pollDeviceEvents: (pollUrl: string) => Promise<DeviceEvent[]>
}