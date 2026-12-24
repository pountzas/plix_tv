import type {
  ContinueWatchingItemDto,
  DeviceDto,
  EpisodeDto,
  LibraryDto,
  MemoryItemDto,
  MediaVersionDto,
  MovieDetailDto,
  MovieDto,
  PairingCompleteResponse,
  PairingStartResponse,
  ServerInfoDto,
  ShowDetailDto,
  WatchProvidersDto,
  ShowDto,
  GreekFreeTvChannelDto,
  OfficialPageProgressWrite,
  TrackDto,
  PlaybackCommand,
  PlaybackSessionRequest,
  PlaybackSessionResponse,
  PlixClient,
} from './types'
import { PlixHttpError } from './types'
import { pinnedFetch } from 'plix-pinned-http'
import { createPinnedNativeFetch } from './pinnedTransport'
import { probeHealth } from './serverHealth'

const MEMORIES_PAGE_SIZE = 100

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

function memoriesPageUrl(
  baseUrl: string,
  limit: number,
  offset: number,
): string {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  })
  return joinUrl(baseUrl, `/api/memories?${params}`)
}

function usesHttps(baseUrl: string): boolean {
  return baseUrl.startsWith('https://')
}

export function createClient(opts: {
  baseUrl: string
  fetchImpl?: typeof fetch
  token: string | null
  certSha256?: string | null
}): PlixClient {
  const certPin = opts.certSha256 ?? null
  const fetchFn =
    opts.fetchImpl ??
    (usesHttps(opts.baseUrl)
      ? createPinnedNativeFetch(certPin)
      : fetch)

  function authHeaders(): Record<string, string> {
    if (opts.token === null) {
      return {}
    }
    return { Authorization: `Bearer ${opts.token}` }
  }

  return {
    startPairing: async (): Promise<PairingStartResponse> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/pairing/start'), {
        method: 'POST',
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new PlixHttpError(response.status)
      }
      return (await response.json()) as PairingStartResponse
    },
    completePairing: async (input): Promise<PairingCompleteResponse> => {
      const url = joinUrl(opts.baseUrl, '/api/pairing/complete')
      const init: RequestInit = {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          pin: input.pin,
          deviceName: input.deviceName,
          deviceKind: input.deviceKind,
        }),
      }
      if (usesHttps(opts.baseUrl)) {
        const body = init.body as string
        const pinned = await pinnedFetch(url, {
          method: 'POST',
          headers: (init.headers ?? {}) as Record<string, string>,
          body,
          certSha256: null,
          trustOnFirstUse: true,
        })
        if (pinned.status < 200 || pinned.status >= 300) {
          throw new Error(`completePairing failed: ${pinned.status}`)
        }
        const result = JSON.parse(pinned.body) as PairingCompleteResponse
        if (!result.certSha256 || result.certSha256.trim() === '') {
          throw new Error('completePairing missing certSha256')
        }
        const expected = result.certSha256.trim().toLowerCase()
        const got = pinned.peerCertSha256?.trim().toLowerCase() ?? ''
        if (got !== expected) {
          throw new Error('pairing certificate pin mismatch')
        }
        return result
      }
      const response = await fetchFn(url, init)
      if (!response.ok) {
        throw new Error(`completePairing failed: ${response.status}`)
      }
      return (await response.json()) as PairingCompleteResponse
    },
    listLibraries: async (): Promise<LibraryDto[]> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/libraries'), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`listLibraries failed: ${response.status}`)
      }
      return (await response.json()) as LibraryDto[]
    },
    listMovies: async (): Promise<MovieDto[]> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/movies'), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`listMovies failed: ${response.status}`)
      }
      return (await response.json()) as MovieDto[]
    },
    getMovie: async (movieId): Promise<MovieDetailDto> => {
      const response = await fetchFn(
        joinUrl(opts.baseUrl, `/api/movies/${encodeURIComponent(movieId)}`),
        { headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`getMovie failed: ${response.status}`)
      }
      return (await response.json()) as MovieDetailDto
    },
    listMovieVersions: async (movieId): Promise<MediaVersionDto[]> => {
      const response = await fetchFn(
        joinUrl(
          opts.baseUrl,
          `/api/movies/${encodeURIComponent(movieId)}/versions`,
        ),
        { headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`listMovieVersions failed: ${response.status}`)
      }
      return (await response.json()) as MediaVersionDto[]
    },
    listEpisodeVersions: async (episodeId): Promise<MediaVersionDto[]> => {
      const response = await fetchFn(
        joinUrl(
          opts.baseUrl,
          `/api/episodes/${encodeURIComponent(episodeId)}/versions`,
        ),
        { headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`listEpisodeVersions failed: ${response.status}`)
      }
      return (await response.json()) as MediaVersionDto[]
    },
    getMovieWatchProviders: async (
      movieId,
      region,
    ): Promise<WatchProvidersDto> => {
      const query = new URLSearchParams({ region })
      const response = await fetchFn(
        joinUrl(
          opts.baseUrl,
          `/api/movies/${encodeURIComponent(movieId)}/watch-providers?${query.toString()}`,
        ),
        { headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`getMovieWatchProviders failed: ${response.status}`)
      }
      return (await response.json()) as WatchProvidersDto
    },
    listShows: async (): Promise<ShowDto[]> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/shows'), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`listShows failed: ${response.status}`)
      }
      return (await response.json()) as ShowDto[]
    },
    getShow: async (showId): Promise<ShowDetailDto> => {
      const response = await fetchFn(
        joinUrl(opts.baseUrl, `/api/shows/${encodeURIComponent(showId)}`),
        { headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`getShow failed: ${response.status}`)
      }
      return (await response.json()) as ShowDetailDto
    },
    getShowWatchProviders: async (
      showId,
      region,
    ): Promise<WatchProvidersDto> => {
      const query = new URLSearchParams({ region })
      const response = await fetchFn(
        joinUrl(
          opts.baseUrl,
          `/api/shows/${encodeURIComponent(showId)}/watch-providers?${query.toString()}`,
        ),
        { headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`getShowWatchProviders failed: ${response.status}`)
      }
      return (await response.json()) as WatchProvidersDto
    },
    listShowEpisodes: async (showId): Promise<EpisodeDto[]> => {
      const response = await fetchFn(
        joinUrl(opts.baseUrl, `/api/shows/${encodeURIComponent(showId)}/episodes`),
        { headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`listShowEpisodes failed: ${response.status}`)
      }
      return (await response.json()) as EpisodeDto[]
    },
    listTracks: async (): Promise<TrackDto[]> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/music/tracks'), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`listTracks failed: ${response.status}`)
      }
      return (await response.json()) as TrackDto[]
    },
    listMemories: async (): Promise<MemoryItemDto[]> => {
      const items: MemoryItemDto[] = []
      let offset = 0
      let hasMore = true
      while (hasMore) {
        const response = await fetchFn(
          memoriesPageUrl(opts.baseUrl, MEMORIES_PAGE_SIZE, offset),
          { headers: authHeaders() },
        )
        if (!response.ok) {
          throw new Error(`listMemories failed: ${response.status}`)
        }
        const page = (await response.json()) as MemoryItemDto[]
        if (page.length > MEMORIES_PAGE_SIZE) {
          return page
        }
        items.push(...page)
        hasMore = page.length >= MEMORIES_PAGE_SIZE
        if (hasMore) {
          offset += page.length
        }
      }
      return items
    },
    getContinueWatching: async (): Promise<ContinueWatchingItemDto[]> => {
      const response = await fetchFn(
        joinUrl(opts.baseUrl, '/api/continue-watching'),
        { headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`getContinueWatching failed: ${response.status}`)
      }
      return (await response.json()) as ContinueWatchingItemDto[]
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
      if (!response.ok) {
        throw new PlixHttpError(response.status)
      }
      return (await response.json()) as PlaybackSessionResponse
    },
    listDevices: async (): Promise<DeviceDto[]> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/devices'), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`listDevices failed: ${response.status}`)
      }
      return (await response.json()) as DeviceDto[]
    },
    patchDeviceParentalLimit: async (
      deviceId: string,
      maxPegi: number | null,
    ): Promise<void> => {
      const response = await fetchFn(
        joinUrl(
          opts.baseUrl,
          `/api/devices/${encodeURIComponent(deviceId)}/parental-limit`,
        ),
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify({ maxPegi }),
        },
      )
      if (!response.ok) {
        throw new PlixHttpError(response.status)
      }
    },
    deleteDevice: async (deviceId: string): Promise<void> => {
      const response = await fetchFn(
        joinUrl(opts.baseUrl, `/api/devices/${encodeURIComponent(deviceId)}`),
        { method: 'DELETE', headers: authHeaders() },
      )
      if (!response.ok) {
        throw new PlixHttpError(response.status)
      }
    },
    getServerInfo: async (): Promise<ServerInfoDto> => {
      const response = await fetchFn(joinUrl(opts.baseUrl, '/api/server'), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`getServerInfo failed: ${response.status}`)
      }
      return (await response.json()) as ServerInfoDto
    },
    probeServerHealth: async () => probeHealth(fetchFn, opts.baseUrl),
    sendPlaybackCommand: async (sessionId, command: PlaybackCommand) => {
      const response = await fetchFn(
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
      const response = await fetchFn(
        joinUrl(opts.baseUrl, `/api/playback/session/${encodeURIComponent(sessionId)}`),
        { method: 'DELETE', headers: authHeaders() },
      )
      if (!response.ok) {
        throw new Error(`deletePlaybackSession failed: ${response.status}`)
      }
    },
    putProgress: async (mediaId, positionMs) => {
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
      if (!response.ok) {
        throw new Error(`putProgress failed: ${response.status}`)
      }
    },
    putOfficialPageProgress: async (mediaId, body: OfficialPageProgressWrite) => {
      const response = await fetchFn(
        joinUrl(opts.baseUrl, `/api/progress/${encodeURIComponent(mediaId)}`),
        {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify(body),
        },
      )
      if (!response.ok) {
        throw new Error(`putOfficialPageProgress failed: ${response.status}`)
      }
    },
    listGreekFreeTvChannels: async (region?: string) => {
      const trimmedRegion = region?.trim()
      const path =
        trimmedRegion != null && trimmedRegion !== ''
          ? `/api/greek-free-tv/channels?region=${encodeURIComponent(trimmedRegion.toUpperCase())}`
          : '/api/greek-free-tv/channels'
      const response = await fetchFn(joinUrl(opts.baseUrl, path), {
        headers: authHeaders(),
      })
      if (!response.ok) {
        throw new Error(`listGreekFreeTvChannels failed: ${response.status}`)
      }
      return (await response.json()) as GreekFreeTvChannelDto[]
    },
    getProgress: async (mediaId) => {
      const response = await fetchFn(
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
      const response = await fetchFn(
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