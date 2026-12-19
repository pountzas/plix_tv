import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, test, vi } from 'vitest'
import { HomeScreen } from './HomeScreen'
import type { HomeScreenProps } from './HomeScreen'
import { focusIdForMovie, focusIdForTab } from './homeFocus'

const secureFetch = vi.fn(async () => new Response(null, { status: 404 }))

const sampleMovies = [
  {
    id: 'm1',
    title: 'Heat',
    year: 1995,
    libraryId: 'lib',
    posterUrl: '/images/m1',
  },
  {
    id: 'm2',
    title: 'Collateral',
    year: 2004,
    libraryId: 'lib',
    posterUrl: '/images/m2',
  },
]

function renderHome(overrides: Partial<HomeScreenProps> = {}) {
  const props: HomeScreenProps = {
    browseTab: 'home',
    onBrowseTabChange: vi.fn(),
    movies: [],
    shows: [],
    continueWatching: [],
    baseUrl: 'http://127.0.0.1:32400',
    token: 'test-token',
    secureFetch,
    onNavigate: vi.fn(),
    ...overrides,
  }
  return { ...render(<HomeScreen {...props} />), props }
}

describe('HomeScreen', () => {
  beforeAll(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn()
  })

  test('renders Paper 2-0 top tabs without Memories', () => {
    renderHome()
    const tabs = within(screen.getByTestId('home-top-tabs'))
    expect(tabs.getByRole('button', { name: 'Home' })).toBeInTheDocument()
    expect(tabs.getByRole('button', { name: 'Movies' })).toBeInTheDocument()
    expect(tabs.getByRole('button', { name: 'TV Shows' })).toBeInTheDocument()
    expect(tabs.getByRole('button', { name: 'Settings' })).toBeInTheDocument()
    expect(tabs.queryByRole('button', { name: 'Memories' })).toBeNull()
  })

  test('shows empty library message on home tab', () => {
    renderHome()
    expect(screen.getByTestId('home-empty')).toHaveTextContent(
      'No movies or shows in library',
    )
  })

  test('lists continue watching and library rows when data is present', () => {
    renderHome({
      movies: [sampleMovies[0]],
      shows: [
        {
          id: 's1',
          title: 'The Bear',
          libraryId: 'lib',
          seasonCount: 2,
          posterUrl: '/images/s1',
        },
      ],
      continueWatching: [
        {
          mediaId: 'm1',
          mediaKind: 'movie',
          title: 'Heat',
          positionMs: 1000,
          durationMs: 10_000,
          posterUrl: '/images/m1',
        },
      ],
    })
    expect(screen.getByText('Continue watching')).toBeInTheDocument()
    expect(screen.getByText('Movies · 1')).toBeInTheDocument()
    expect(screen.getByText('TV Shows · 1')).toBeInTheDocument()
    expect(screen.queryByTestId('home-empty')).toBeNull()
  })

  test('arrow keys move focus along the movies row', () => {
    renderHome({
      browseTab: 'home',
      continueWatching: [],
      movies: sampleMovies,
      shows: [],
    })

    const firstId = focusIdForMovie('m1')
    const secondId = focusIdForMovie('m2')
    expect(
      document.querySelector(`[data-focus-id="${firstId}"]`),
    ).toHaveAttribute('tabindex', '0')

    fireEvent.keyDown(window, { keyCode: 39 })
    expect(
      document.querySelector(`[data-focus-id="${secondId}"]`),
    ).toHaveAttribute('tabindex', '0')
  })

  test('enter on a movie poster calls onNavigate', () => {
    const onNavigate = vi.fn()
    renderHome({
      continueWatching: [],
      movies: [sampleMovies[0]],
      shows: [],
      onNavigate,
    })

    fireEvent.keyDown(window, { keyCode: 13 })
    expect(onNavigate).toHaveBeenCalledWith({
      kind: 'playMovie',
      movieId: 'm1',
    })
  })

  test('enter on Movies tab calls onBrowseTabChange', () => {
    const onBrowseTabChange = vi.fn()
    renderHome({
      continueWatching: [],
      movies: [],
      shows: [],
      onBrowseTabChange,
    })

    fireEvent.keyDown(window, { keyCode: 39 })
    expect(
      document.querySelector(`[data-focus-id="${focusIdForTab('movies')}"]`),
    ).toHaveAttribute('tabindex', '0')

    fireEvent.keyDown(window, { keyCode: 13 })
    expect(onBrowseTabChange).toHaveBeenCalledWith('movies')
  })
})