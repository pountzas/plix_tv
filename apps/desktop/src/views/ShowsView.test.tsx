import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlixClient, ShowDto } from '../api/types'
import { browseShows, showTitleInitials } from './showBrowse'
import { ShowsView } from './ShowsView'

function renderShowsView(client: PlixClient) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ShowsView client={client} baseUrl="http://127.0.0.1:32400" />
    </QueryClientProvider>,
  )
}

const sampleShows: ShowDto[] = [
  {
    id: 'show-bear',
    title: 'The Bear',
    libraryId: 'lib-tv',
    posterUrl: '/images/show-bear',
    seasonCount: 3,
    episodeCount: 28,
  },
  {
    id: 'show-sev',
    title: 'Severance',
    libraryId: 'lib-tv',
    posterUrl: null,
    seasonCount: 2,
    episodeCount: 18,
  },
  {
    id: 'show-arc',
    title: 'Arcane',
    libraryId: 'lib-tv',
    posterUrl: null,
    seasonCount: 2,
    episodeCount: 9,
  },
]

describe('showBrowse helpers', () => {
  it('showTitleInitials uses the first letters of up to two words', () => {
    expect(showTitleInitials('The Bear')).toBe('TB')
    expect(showTitleInitials('Severance')).toBe('S')
  })

  it('browseShows sorts A–Z and filters by title', () => {
    const ordered = browseShows(sampleShows, '')
    expect(ordered.map((show) => show.title)).toEqual([
      'Arcane',
      'Severance',
      'The Bear',
    ])

    const filtered = browseShows(sampleShows, 'bear')
    expect(filtered.map((show) => show.title)).toEqual(['The Bear'])
  })
})

describe('ShowsView', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lists shows with season counts sorted A–Z', async () => {
    const client: PlixClient = {
      listLibraries: vi.fn(),
      createLibrary: vi.fn(),
      listMovies: vi.fn(),
      listShows: vi.fn().mockResolvedValue(sampleShows),
      listArtists: vi.fn(),
      listAlbums: vi.fn(),
      listTracks: vi.fn(),
      createPlaybackSession: vi.fn(),
      scanLibrary: vi.fn(),
      startPairing: vi.fn(),
      checkHealth: vi.fn(),
    }

    renderShowsView(client)

    expect(
      await screen.findByRole('heading', { name: 'All shows · 3 · A–Z' }),
    ).toBeTruthy()
    const titles = screen.getAllByRole('button', { name: /Open show/ }).map(
      (button) => button.textContent,
    )
    expect(titles[0]).toContain('Arcane')
    expect(titles[1]).toContain('Severance')
    expect(screen.getAllByText('2 seasons').length).toBe(2)
    expect(screen.getByText('3 seasons')).toBeTruthy()
  })

  it('renders a poster image or an initials tile', async () => {
    const client: PlixClient = {
      listLibraries: vi.fn(),
      createLibrary: vi.fn(),
      listMovies: vi.fn(),
      listShows: vi.fn().mockResolvedValue(sampleShows),
      listArtists: vi.fn(),
      listAlbums: vi.fn(),
      listTracks: vi.fn(),
      createPlaybackSession: vi.fn(),
      scanLibrary: vi.fn(),
      startPairing: vi.fn(),
      checkHealth: vi.fn(),
    }

    renderShowsView(client)

    const poster = await screen.findByRole('img', { name: 'The Bear' })
    expect(poster.getAttribute('src')).toBe(
      'http://127.0.0.1:32400/images/show-bear',
    )
    expect(screen.getByLabelText('Severance poster initials').textContent).toBe(
      'S',
    )
  })

  it('filters shows with the search field', async () => {
    const client: PlixClient = {
      listLibraries: vi.fn(),
      createLibrary: vi.fn(),
      listMovies: vi.fn(),
      listShows: vi.fn().mockResolvedValue(sampleShows),
      listArtists: vi.fn(),
      listAlbums: vi.fn(),
      listTracks: vi.fn(),
      createPlaybackSession: vi.fn(),
      scanLibrary: vi.fn(),
      startPairing: vi.fn(),
      checkHealth: vi.fn(),
    }

    renderShowsView(client)
    await screen.findByRole('heading', { name: 'All shows · 3 · A–Z' })

    fireEvent.change(screen.getByLabelText('Search shows'), {
      target: { value: 'arc' },
    })

    expect(screen.getAllByRole('button', { name: /Open show/ }).length).toBe(1)
    expect(screen.getByText('Arcane')).toBeTruthy()
    expect(
      screen.getByRole('heading', { name: 'All shows · 1 · A–Z' }),
    ).toBeTruthy()
  })

  it('opens a placeholder when a show is selected', async () => {
    const client: PlixClient = {
      listLibraries: vi.fn(),
      createLibrary: vi.fn(),
      listMovies: vi.fn(),
      listShows: vi.fn().mockResolvedValue(sampleShows),
      listArtists: vi.fn(),
      listAlbums: vi.fn(),
      listTracks: vi.fn(),
      createPlaybackSession: vi.fn(),
      scanLibrary: vi.fn(),
      startPairing: vi.fn(),
      checkHealth: vi.fn(),
    }

    renderShowsView(client)

    fireEvent.click(
      await screen.findByRole('button', { name: 'Open show Severance' }),
    )

    expect(
      await screen.findByText(
        'Show detail with seasons and episodes is coming in a future update.',
      ),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to all shows' }))
    expect(
      screen.getByRole('heading', { name: 'All shows · 3 · A–Z' }),
    ).toBeTruthy()
  })
})