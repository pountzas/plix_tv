import type {
  LibraryDto,
  LibraryKindDto,
  MovieDto,
  PairingStartResponse,
  PlaybackSessionRequest,
  PlaybackSessionResponse,
  PlixClient,
  ScanSummaryDto,
} from './types'

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

export function createClient(baseUrl: string): PlixClient {
  return {
    listLibraries: async (): Promise<LibraryDto[]> => {
      const response = await fetch(joinUrl(baseUrl, '/api/libraries'))
      if (!response.ok) {
        throw new Error(`listLibraries failed: ${response.status}`)
      }
      return (await response.json()) as LibraryDto[]
    },
    createLibrary: async (input: {
      name: string
      kind: LibraryKindDto
      path: string
    }): Promise<LibraryDto> => {
      const response = await fetch(joinUrl(baseUrl, '/api/libraries'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      })
      if (!response.ok) {
        throw new Error(`createLibrary failed: ${response.status}`)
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
    startPairing: async (): Promise<PairingStartResponse> => {
      const response = await fetch(joinUrl(baseUrl, '/api/pairing/start'), {
        method: 'POST',
      })
      if (!response.ok) {
        throw new Error(`startPairing failed: ${response.status}`)
      }
      return (await response.json()) as PairingStartResponse
    },
  }
}
