import type {
  AlbumDto,
  ArtistDto,
  ContinueWatchingItemDto,
  CreateLibraryInput,
  EpisodeDto,
  LibraryDto,
  MemoryItemDto,
  MediaVersionDto,
  MovieDto,
  MovieDetailDto,
  ShowDetailDto,
  ShowDto,
  DeviceDto,
  PairingStartResponse,
  PlaybackSessionRequest,
  ServerInfoDto,
  PlaybackSessionResponse,
  PlixClient,
  UpdateGreekFreeTvLibraryInput,
  GreekFreeTvChannelDto,
  OfficialPageProgressWrite,
  WatchProvidersDto,
  LibraryScanStatusDto,
  ScanSummaryDto,
  TrackDto,
} from './types'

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

function watchProvidersPath(
  catalog: 'movies' | 'shows',
  catalogId: string,
  region?: string,
): string {
  const encodedId = encodeURIComponent(catalogId)
  const base = `/api/${catalog}/${encodedId}/watch-providers`
  const trimmedRegion = region?.trim()
  if (trimmedRegion == null || trimmedRegion === '') {
    return base
  }
  return `${base}?region=${encodeURIComponent(trimmedRegion.toUpperCase())}`
}

export function createClient(baseUrl: string): PlixClient {
  return {
    listLibraries: async (region?: string): Promise<LibraryDto[]> => {
      const trimmedRegion = region?.trim()
      const librariesPath =
        trimmedRegion != null && trimmedRegion !== ''
          ? `/api/libraries?region=${encodeURIComponent(trimmedRegion.toUpperCase())}`
          : '/api/libraries'
      const response = await fetch(joinUrl(baseUrl, librariesPath))
      if (!response.ok) {
        throw new Error(`listLibraries failed: ${response.status}`)
      }
      return (await response.json()) as LibraryDto[]
    },
    createLibrary: async (input: CreateLibraryInput): Promise<LibraryDto> => {
      const body =
        input.kind === 'greekFreeTv'
          ? {
              name: input.name,
              kind: input.kind,
              enabledChannels: input.enabledChannels,
            }
          : input
      const response = await fetch(joinUrl(baseUrl, '/api/libraries'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        throw new Error(`createLibrary failed: ${response.status}`)
      }
      return (await response.json()) as LibraryDto
    },
    updateGreekFreeTvLibrary: async (
      libraryId: string,
      input: UpdateGreekFreeTvLibraryInput,
    ): Promise<LibraryDto> => {
      const response = await fetch(
        joinUrl(
          baseUrl,
          `/api/libraries/${encodeURIComponent(libraryId)}`,
        ),
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
        },
      )
      if (!response.ok) {
        throw new Error(`updateGreekFreeTvLibrary failed: ${response.status}`)
      }
      return (await response.json()) as LibraryDto
    },
    deleteLibrary: async (libraryId: string): Promise<void> => {
      const response = await fetch(
        joinUrl(
          baseUrl,
          `/api/libraries/${encodeURIComponent(libraryId)}`,
        ),
        { method: 'DELETE' },
      )
      if (!response.ok) {
        throw new Error(`deleteLibrary failed: ${response.status}`)
      }
    },
    patchLibrary: async (
      libraryId: string,
      input: { hidden: boolean },
    ): Promise<LibraryDto> => {
      const response = await fetch(
        joinUrl(
          baseUrl,
          `/api/libraries/${encodeURIComponent(libraryId)}`,
        ),
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
        },
      )
      if (!response.ok) {
        throw new Error(`patchLibrary failed: ${response.status}`)
      }
      return (await response.json()) as LibraryDto
    },
    listMovies: async (): Promise<MovieDto[]> => {
      const response = await fetch(joinUrl(baseUrl, '/api/movies'))
      if (!response.ok) {
        throw new Error(`listMovies failed: ${response.status}`)
      }
      return (await response.json()) as MovieDto[]
    },
    getMovie: async (movieId: string): Promise<MovieDetailDto> => {
      const response = await fetch(
        joinUrl(baseUrl, `/api/movies/${encodeURIComponent(movieId)}`),
      )
      if (!response.ok) {
        throw new Error(`getMovie failed: ${response.status}`)
      }
      return (await response.json()) as MovieDetailDto
    },
    listMovieVersions: async (movieId: string): Promise<MediaVersionDto[]> => {
      const response = await fetch(
        joinUrl(
          baseUrl,
          `/api/movies/${encodeURIComponent(movieId)}/versions`,
        ),
      )
      if (!response.ok) {
        throw new Error(`listMovieVersions failed: ${response.status}`)
      }
      return (await response.json()) as MediaVersionDto[]
    },
    listShows: async (): Promise<ShowDto[]> => {
      const response = await fetch(joinUrl(baseUrl, '/api/shows'))
      if (!response.ok) {
        throw new Error(`listShows failed: ${response.status}`)
      }
      return (await response.json()) as ShowDto[]
    },
    getShow: async (showId: string): Promise<ShowDetailDto> => {
      const response = await fetch(
        joinUrl(baseUrl, `/api/shows/${encodeURIComponent(showId)}`),
      )
      if (!response.ok) {
        throw new Error(`getShow failed: ${response.status}`)
      }
      return (await response.json()) as ShowDetailDto
    },
    listShowEpisodes: async (showId: string): Promise<EpisodeDto[]> => {
      const response = await fetch(
        joinUrl(
          baseUrl,
          `/api/shows/${encodeURIComponent(showId)}/episodes`,
        ),
      )
      if (!response.ok) {
        throw new Error(`listShowEpisodes failed: ${response.status}`)
      }
      return (await response.json()) as EpisodeDto[]
    },
    listArtists: async (): Promise<ArtistDto[]> => {
      const response = await fetch(joinUrl(baseUrl, '/api/music/artists'))
      if (!response.ok) {
        throw new Error(`listArtists failed: ${response.status}`)
      }
      return (await response.json()) as ArtistDto[]
    },
    listAlbums: async (): Promise<AlbumDto[]> => {
      const response = await fetch(joinUrl(baseUrl, '/api/music/albums'))
      if (!response.ok) {
        throw new Error(`listAlbums failed: ${response.status}`)
      }
      return (await response.json()) as AlbumDto[]
    },
    listTracks: async (): Promise<TrackDto[]> => {
      const response = await fetch(joinUrl(baseUrl, '/api/music/tracks'))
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
        const response = await fetch(
          memoriesPageUrl(baseUrl, MEMORIES_PAGE_SIZE, offset),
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
    createPlaybackSession: async (
      input: PlaybackSessionRequest,
    ): Promise<PlaybackSessionResponse> => {
      const response = await fetch(
        joinUrl(baseUrl, '/api/playback/session'),
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
        },
      )
      if (!response.ok) {
        throw new Error(`createPlaybackSession failed: ${response.status}`)
      }
      return (await response.json()) as PlaybackSessionResponse
    },
    scanLibrary: async (libraryId: string): Promise<ScanSummaryDto> => {
      const response = await fetch(
        joinUrl(baseUrl, `/api/libraries/${encodeURIComponent(libraryId)}/scan`),
        { method: 'POST' },
      )
      if (!response.ok) {
        throw new Error(`scanLibrary failed: ${response.status}`)
      }
      return (await response.json()) as ScanSummaryDto
    },
    getLibraryScanStatus: async (
      libraryId: string,
    ): Promise<LibraryScanStatusDto> => {
      const response = await fetch(
        joinUrl(baseUrl, `/api/libraries/${encodeURIComponent(libraryId)}/scan`),
      )
      if (!response.ok) {
        throw new Error(`getLibraryScanStatus failed: ${response.status}`)
      }
      return (await response.json()) as LibraryScanStatusDto
    },
    getContinueWatching: async (): Promise<ContinueWatchingItemDto[]> => {
      const response = await fetch(joinUrl(baseUrl, '/api/continue-watching'))
      if (!response.ok) {
        throw new Error(`getContinueWatching failed: ${response.status}`)
      }
      return (await response.json()) as ContinueWatchingItemDto[]
    },
    startPairing: async (): Promise<PairingStartResponse> => {
      const response = await fetch(joinUrl(baseUrl, '/api/pairing/start'), {
        method: 'POST',
      })
      if (!response.ok) {
        throw new Error(`startPairing failed: ${response.status}`)
      }
      return (await response.json()) as PairingStartResponse
    },
    checkHealth: async (): Promise<boolean> => {
      const response = await fetch(joinUrl(baseUrl, '/health'))
      return response.ok
    },
    listDevices: async (): Promise<DeviceDto[]> => {
      const response = await fetch(joinUrl(baseUrl, '/api/devices'))
      if (!response.ok) {
        throw new Error(`listDevices failed: ${response.status}`)
      }
      return (await response.json()) as DeviceDto[]
    },
    patchDeviceAdmin: async (
      deviceId: string,
      isAdmin: boolean,
    ): Promise<void> => {
      const response = await fetch(
        joinUrl(
          baseUrl,
          `/api/devices/${encodeURIComponent(deviceId)}/admin`,
        ),
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ isAdmin }),
        },
      )
      if (!response.ok) {
        throw new Error(`patchDeviceAdmin failed: ${response.status}`)
      }
    },
    patchDeviceParentalLimit: async (
      deviceId: string,
      maxPegi: number | null,
    ): Promise<void> => {
      const response = await fetch(
        joinUrl(
          baseUrl,
          `/api/devices/${encodeURIComponent(deviceId)}/parental-limit`,
        ),
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ maxPegi }),
        },
      )
      if (!response.ok) {
        throw new Error(
          `patchDeviceParentalLimit failed: ${response.status}`,
        )
      }
    },
    deleteDevice: async (deviceId: string): Promise<void> => {
      const response = await fetch(
        joinUrl(baseUrl, `/api/devices/${encodeURIComponent(deviceId)}`),
        { method: 'DELETE' },
      )
      if (!response.ok) {
        throw new Error(`deleteDevice failed: ${response.status}`)
      }
    },
    getServerInfo: async (): Promise<ServerInfoDto> => {
      const response = await fetch(joinUrl(baseUrl, '/api/server'))
      if (!response.ok) {
        throw new Error(`getServerInfo failed: ${response.status}`)
      }
      return (await response.json()) as ServerInfoDto
    },
    getMovieWatchProviders: async (
      movieId: string,
      region?: string,
    ): Promise<WatchProvidersDto> => {
      const response = await fetch(
        joinUrl(baseUrl, watchProvidersPath('movies', movieId, region)),
      )
      if (!response.ok) {
        throw new Error(`getMovieWatchProviders failed: ${response.status}`)
      }
      return (await response.json()) as WatchProvidersDto
    },
    getShowWatchProviders: async (
      showId: string,
      region?: string,
    ): Promise<WatchProvidersDto> => {
      const response = await fetch(
        joinUrl(baseUrl, watchProvidersPath('shows', showId, region)),
      )
      if (!response.ok) {
        throw new Error(`getShowWatchProviders failed: ${response.status}`)
      }
      return (await response.json()) as WatchProvidersDto
    },
    listGreekFreeTvChannels: async (
      region?: string,
    ): Promise<GreekFreeTvChannelDto[]> => {
      const trimmedRegion = region?.trim()
      const path =
        trimmedRegion != null && trimmedRegion !== ''
          ? `/api/greek-free-tv/channels?region=${encodeURIComponent(trimmedRegion.toUpperCase())}`
          : '/api/greek-free-tv/channels'
      const response = await fetch(joinUrl(baseUrl, path))
      if (!response.ok) {
        throw new Error(`listGreekFreeTvChannels failed: ${response.status}`)
      }
      return (await response.json()) as GreekFreeTvChannelDto[]
    },
    putOfficialPageProgress: async (
      mediaId: string,
      body: OfficialPageProgressWrite,
    ): Promise<void> => {
      const response = await fetch(
        joinUrl(
          baseUrl,
          `/api/progress/${encodeURIComponent(mediaId)}`,
        ),
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        },
      )
      if (!response.ok) {
        throw new Error(`putOfficialPageProgress failed: ${response.status}`)
      }
    },
  }
}
