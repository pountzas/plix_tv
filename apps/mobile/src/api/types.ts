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
  targetDeviceId?: string
  clientCapabilities?: Record<string, unknown> | null
}

export type PlaybackModeDto = 'direct_play' | 'unavailable' | 'transcode' | 'remux'

export type PlaybackSessionResponse = {
  mode: PlaybackModeDto
  url: string | null
  reason: string | null
  sessionId?: string | null
}

export type DeviceDto = {
  id: string
  name: string
  kind: DeviceKindDto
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
}

export type PlixClient = {
  completePairing: (input: {
    pin: string
    deviceName: string
    deviceKind: DeviceKindDto
  }) => Promise<PairingCompleteResponse>
  listMovies: () => Promise<MovieDto[]>
  createPlaybackSession: (
    input: PlaybackSessionRequest,
  ) => Promise<PlaybackSessionResponse>
  listDevices: () => Promise<DeviceDto[]>
  sendPlaybackCommand: (
    sessionId: string,
    command: PlaybackCommand,
  ) => Promise<void>
  deletePlaybackSession: (sessionId: string) => Promise<void>
  putProgress: (mediaId: string, positionMs: number) => Promise<void>
  getProgress: (mediaId: string) => Promise<number | null>
}
