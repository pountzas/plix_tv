import type {
  DeviceDto,
  EpisodeDto,
  MovieDto,
  PairingCompleteResponse,
  ShowDto,
  TrackDto,
  PlaybackCommand,
  PlaybackSessionRequest,
  PlaybackSessionResponse,
  PlixClient,
} from './types'
import { rejectUnpinnedHttps } from './pinnedFetch'

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

export function createClient(opts: {
  baseUrl: string
  fetchImpl?: typeof fetch
  token: string | null
  certSha256?: string | null
}): PlixClient {
  const fetchFn = opts.fetchImpl ?? fetch
  const certPin = opts.certSha256 ?? null

  function lanFetch(input: string, init?: RequestInit): Promise<Response> {
    rejectUnpinnedHttps(input.startsWith('http') ? input : `${opts.baseUrl}${input}`, certPin)
    return fetchFn(input, init)
  }

  function authHeaders(): Record<string, string> {
    if (opts.token === null) {
      return {}
    }
    return { Authorization: `Bearer ${opts.token}` }
  }

  return {
    completePairing: async (input): Promise<PairingCompleteResponse> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/pairing/complete'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          pin: input.pin,
          deviceName: input.deviceName,
          deviceKind: input.deviceKind,
        }),
      })
      if (!response.ok) {
        throw new Error(`completePairing failed: ${response.status}`)
      }
      return (await response.json()) as PairingCompleteResponse
    },
    listMovies: async (): Promise<MovieDto[]> => {
      const response = await lanFetch(joinUrl(opts.baseUrl, '/api/movies'), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`listMovies failed: ${response.status}`)
      }
      return (await response.json()) as MovieDto[]
    },
    listShows: async (): Promise<ShowDto[]> => {
      const response = await lanFetch(joinUrl(opts.baseUrl, '/api/shows'), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`listShows failed: ${response.status}`)
      }
      return (await response.json()) as ShowDto[]
    },
    listShowEpisodes: async (showId): Promise<EpisodeDto[]> => {
      const response = await lanFetch(
        joinUrl(opts.baseUrl, `/api/shows/${encodeURIComponent(showId)}/episodes`),
        { headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`listShowEpisodes failed: ${response.status}`)
      }
      return (await response.json()) as EpisodeDto[]
    },
    listTracks: async (): Promise<TrackDto[]> => {
      const response = await lanFetch(joinUrl(opts.baseUrl, '/api/music/tracks'), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`listTracks failed: ${response.status}`)
      }
      return (await response.json()) as TrackDto[]
    },
    createPlaybackSession: async (
      input: PlaybackSessionRequest,
    ): Promise<PlaybackSessionResponse> => {
      const response = await lanFetch(joinUrl(opts.baseUrl, '/api/playback/session'), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify(input),
      })
      if (!response.ok) {
        throw new Error(`createPlaybackSession failed: ${response.status}`)
      }
      return (await response.json()) as PlaybackSessionResponse
    },
    listDevices: async (): Promise<DeviceDto[]> => {
      const response = await lanFetch(joinUrl(opts.baseUrl, '/api/devices'), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`listDevices failed: ${response.status}`)
      }
      return (await response.json()) as DeviceDto[]
    },
    sendPlaybackCommand: async (sessionId, command: PlaybackCommand) => {
      const response = await lanFetch(
        joinUrl(
          opts.baseUrl,
          `/api/playback/${encodeURIComponent(sessionId)}/command`,
        ),
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify(command),
        },
      )
      if (!response.ok) {
        throw new Error(`sendPlaybackCommand failed: ${response.status}`)
      }
    },
    deletePlaybackSession: async (sessionId) => {
      const response = await lanFetch(
        joinUrl(opts.baseUrl, `/api/playback/session/${encodeURIComponent(sessionId)}`),
        { method: 'DELETE', headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`deletePlaybackSession failed: ${response.status}`)
      }
    },
    putProgress: async (mediaId, positionMs) => {
      const response = await lanFetch(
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
      if (!response.ok) {
        throw new Error(`putProgress failed: ${response.status}`)
      }
    },
    getProgress: async (mediaId) => {
      const response = await lanFetch(
        joinUrl(opts.baseUrl, `/api/progress/${encodeURIComponent(mediaId)}`),
        { headers: authHeaders() },
      )
      if (response.status === 404) {
        return null
      }
      if (!response.ok) {
        throw new Error(`getProgress failed: ${response.status}`)
      }
      const data = (await response.json()) as { positionMs: number }
      return data.positionMs
    },
    getSessionPosition: async (sessionId) => {
      const response = await lanFetch(
        joinUrl(
          opts.baseUrl,
          `/api/playback/${encodeURIComponent(sessionId)}/position`,
        ),
        { headers: authHeaders() },
      )
      if (response.status === 404) {
        return null
      }
      if (!response.ok) {
        throw new Error(`getSessionPosition failed: ${response.status}`)
      }
      const data = (await response.json()) as { positionMs: number }
      return data.positionMs
    },
  }
}
