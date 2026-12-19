import { assertOk, joinUrl, readJson } from './http.js'
import type {
  ClientCapabilities,
  ContinueWatchingItemDto,
  DeviceDto,
  DeviceEvent,
  EpisodeDto,
  MediaAccessTicketRequest,
  MediaAccessTicketResponse,
  MovieDto,
  PairingCompleteRequest,
  PairingCompleteResponse,
  PairingStartResponse,
  PlaybackSessionRequest,
  PlaybackSessionResponse,
  PlixApiClient,
  ProgressDto,
  ServerInfoDto,
  ShowDetailDto,
  ShowDto,
} from './types.js'

export type CreateClientOptions = {
  baseUrl: string
  token: string | null
  fetchImpl?: typeof fetch
}

export function createClient(opts: CreateClientOptions): PlixApiClient {
  const fetchFn = opts.fetchImpl ?? fetch

  function authHeaders(): Record<string, string> {
    if (opts.token === null) {
      return {}
    }
    return { Authorization: `Bearer ${opts.token}` }
  }

  async function request(
    path: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const response = await fetchFn(joinUrl(opts.baseUrl, path), {
      ...init,
      headers: {
        ...authHeaders(),
        ...Object.fromEntries(new Headers(init.headers).entries()),
      },
    })
    assertOk(response)
    return response
  }

  return {
    completePairing: async (
      input: PairingCompleteRequest,
    ): Promise<PairingCompleteResponse> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/pairing/complete'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      })
      assertOk(response)
      return readJson(response)
    },
    startPairing: async (): Promise<PairingStartResponse> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/pairing/start'), {
        method: 'POST',
      })
      assertOk(response)
      return readJson(response)
    },
    serverInfo: async (): Promise<ServerInfoDto> => {
      const response = await request('/api/server')
      return readJson(response)
    },
    listMovies: async (): Promise<MovieDto[]> => {
      const response = await request('/api/movies')
      return readJson(response)
    },
    listShows: async (): Promise<ShowDto[]> => {
      const response = await request('/api/shows')
      return readJson(response)
    },
    getShow: async (showId: string): Promise<ShowDetailDto> => {
      const response = await request(
        `/api/shows/${encodeURIComponent(showId)}`,
      )
      return readJson(response)
    },
    listShowEpisodes: async (showId: string): Promise<EpisodeDto[]> => {
      const response = await request(
        `/api/shows/${encodeURIComponent(showId)}/episodes`,
      )
      return readJson(response)
    },
    listContinueWatching: async (): Promise<ContinueWatchingItemDto[]> => {
      const response = await request('/api/continue-watching')
      return readJson(response)
    },
    getProgress: async (mediaId: string): Promise<number | null> => {
      const response = await fetchFn(
        joinUrl(opts.baseUrl, `/api/progress/${encodeURIComponent(mediaId)}`),
        { headers: authHeaders() },
      )
      if (response.status === 404) {
        return null
      }
      assertOk(response)
      const data = await readJson<ProgressDto>(response)
      return data.positionMs
    },
    putProgress: async (mediaId: string, positionMs: number): Promise<void> => {
      const response = await fetchFn(
        joinUrl(opts.baseUrl, `/api/progress/${encodeURIComponent(mediaId)}`),
        {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify({ positionMs }),
        },
      )
      assertOk(response)
    },
    createPlaybackSession: async (
      input: PlaybackSessionRequest,
    ): Promise<PlaybackSessionResponse> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/playback/session'), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify(input),
      })
      assertOk(response)
      return readJson(response)
    },
    deletePlaybackSession: async (sessionId: string): Promise<void> => {
      const response = await fetchFn(
        joinUrl(
          opts.baseUrl,
          `/api/playback/session/${encodeURIComponent(sessionId)}`,
        ),
        { method: 'DELETE', headers: authHeaders() },
      )
      assertOk(response)
    },
    putSessionPosition: async (
      sessionId: string,
      positionMs: number,
    ): Promise<void> => {
      const response = await fetchFn(
        joinUrl(
          opts.baseUrl,
          `/api/playback/${encodeURIComponent(sessionId)}/position`,
        ),
        {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify({ positionMs }),
        },
      )
      assertOk(response)
    },
    putDeviceCapabilities: async (
      deviceId: string,
      capabilities: ClientCapabilities,
    ): Promise<void> => {
      const response = await fetchFn(
        joinUrl(
          opts.baseUrl,
          `/api/devices/${encodeURIComponent(deviceId)}/capabilities`,
        ),
        {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify(capabilities),
        },
      )
      assertOk(response)
    },
    listDevices: async (): Promise<DeviceDto[]> => {
      const response = await request('/api/devices')
      return readJson(response)
    },
    deleteDevice: async (deviceId: string): Promise<void> => {
      const response = await fetchFn(
        joinUrl(opts.baseUrl, `/api/devices/${encodeURIComponent(deviceId)}`),
        { method: 'DELETE', headers: authHeaders() },
      )
      assertOk(response)
    },
    createMediaAccessTicket: async (
      input: MediaAccessTicketRequest,
    ): Promise<MediaAccessTicketResponse> => {
      const response = await fetchFn(
        joinUrl(opts.baseUrl, '/api/media/access-ticket'),
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify(input),
        },
      )
      assertOk(response)
      return readJson(response)
    },
    pollDeviceEvents: async (pollUrl: string): Promise<DeviceEvent[]> => {
      const response = await fetchFn(pollUrl, { headers: authHeaders() })
      assertOk(response)
      return readJson(response)
    },
  }
}