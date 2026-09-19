import type {
  LibraryDto,
  LibraryKindDto,
  MovieDto,
  PlaybackSessionRequest,
  PlaybackSessionResponse,
  PlixClient,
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
  }
}
