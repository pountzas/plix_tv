import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PlixClient } from '../api/types'
import * as openOfficialModule from '../lib/openOfficialGreekTitle'
import { GreekFreeTvView } from './GreekFreeTvView'

vi.mock('../lib/openExternalUrl', () => ({
  openExternalUrl: vi.fn().mockResolvedValue(undefined),
}))

function renderView(client: PlixClient) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <GreekFreeTvView client={client} baseUrl="http://127.0.0.1:32400" />
    </QueryClientProvider>,
  )
}

describe('GreekFreeTvView', () => {
  it('shows browse copy and the All channels chip', async () => {
    const client = {
      listGreekFreeTvChannels: vi.fn().mockResolvedValue([]),
      getContinueWatching: vi.fn().mockResolvedValue([]),
      putOfficialPageProgress: vi.fn(),
    } as unknown as PlixClient

    renderView(client)
    await screen.findByText('Greek free TV')
    expect(
      screen.getByText(/official channel pages, opened in your browser/i),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'All channels' }),
    ).toBeTruthy()
  })

  it('records last-opened and opens https in the browser', async () => {
    const putOfficialPageProgress = vi.fn().mockResolvedValue(undefined)
    const { openExternalUrl } = await import('../lib/openExternalUrl')
    const catalog = [
      {
        id: 'gftv:demo',
        libraryId: 'lib-gftv',
        channelId: 'ertflix' as const,
        title: 'Heritage',
        officialPageUrl: 'https://www.ertflix.gr/en/vod/heritage-1',
        watched: false,
      },
    ]
    const client = {
      listGreekFreeTvChannels: vi.fn().mockResolvedValue(catalog),
      getContinueWatching: vi.fn().mockResolvedValue([]),
      putOfficialPageProgress,
    } as unknown as PlixClient

    renderView(client)
    await screen.findByText('Heritage')
    fireEvent.click(screen.getByRole('button', { name: /Open Heritage/i }))
  await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Open on ertflix.gr/i }),
      ).toBeTruthy()
    })
    fireEvent.click(screen.getByRole('button', { name: /Open on ertflix.gr/i }))
    await waitFor(() => {
      expect(openExternalUrl).toHaveBeenCalledWith(
        'https://www.ertflix.gr/en/vod/heritage-1',
      )
      expect(putOfficialPageProgress).toHaveBeenCalledWith('gftv:demo', {
        opened: true,
      })
    })
  })

  it('shows Try again when Continue watching open fails', async () => {
    const openSpy = vi.spyOn(openOfficialModule, 'openOfficialGreekTitle')
    openSpy.mockResolvedValue({
      ok: false,
      url: 'https://www.ertflix.gr/en/vod/heritage-1',
      message: 'Could not open this page in your browser',
    })
    const catalog = [
      {
        id: 'gftv:demo',
        libraryId: 'lib-gftv',
        channelId: 'ertflix' as const,
        title: 'Heritage',
        officialPageUrl: 'https://www.ertflix.gr/en/vod/heritage-1',
        watched: false,
      },
    ]
    const client = {
      listGreekFreeTvChannels: vi.fn().mockResolvedValue(catalog),
      getContinueWatching: vi.fn().mockResolvedValue([
        {
          mediaId: 'gftv:demo',
          mediaKind: 'movie',
          title: 'Heritage',
          progressMode: 'opened',
        },
      ]),
      putOfficialPageProgress: vi.fn(),
    } as unknown as PlixClient

    renderView(client)
    const continueSection = await screen.findByLabelText('Continue watching')
    fireEvent.click(
      within(continueSection).getByRole('button', {
        name: /Open on ertflix\.gr/i,
      }),
    )
    await waitFor(() => {
      expect(
        screen.getByText('Could not open this page in your browser'),
      ).toBeTruthy()
    })
    openSpy.mockRestore()
  })

  it('calls putOfficialPageProgress with watched when Mark as watched is used', async () => {
    const putOfficialPageProgress = vi.fn().mockResolvedValue(undefined)
    const catalog = [
      {
        id: 'gftv:demo',
        libraryId: 'lib-gftv',
        channelId: 'ertflix' as const,
        title: 'Heritage',
        officialPageUrl: 'https://www.ertflix.gr/en/vod/heritage-1',
        watched: false,
      },
    ]
    const client = {
      listGreekFreeTvChannels: vi.fn().mockResolvedValue(catalog),
      getContinueWatching: vi.fn().mockResolvedValue([]),
      putOfficialPageProgress,
    } as unknown as PlixClient

    renderView(client)
    await screen.findByText('Heritage')
    fireEvent.click(screen.getByRole('button', { name: /Open Heritage/i }))
    await screen.findByRole('button', { name: /Mark as watched/i })
    fireEvent.click(screen.getByRole('button', { name: /Mark as watched/i }))
    await waitFor(() => {
      expect(putOfficialPageProgress).toHaveBeenCalledWith('gftv:demo', {
        watched: true,
      })
    })
  })

  it('shows Try again and Copy link on the title detail when open fails', async () => {
    const openSpy = vi.spyOn(openOfficialModule, 'openOfficialGreekTitle')
    openSpy.mockResolvedValue({
      ok: false,
      url: 'https://www.ertflix.gr/en/vod/heritage-1',
      message: 'Could not open this page in your browser',
    })
    const catalog = [
      {
        id: 'gftv:demo',
        libraryId: 'lib-gftv',
        channelId: 'ertflix' as const,
        title: 'Heritage',
        officialPageUrl: 'https://www.ertflix.gr/en/vod/heritage-1',
        watched: false,
      },
    ]
    const client = {
      listGreekFreeTvChannels: vi.fn().mockResolvedValue(catalog),
      getContinueWatching: vi.fn().mockResolvedValue([]),
      putOfficialPageProgress: vi.fn(),
    } as unknown as PlixClient

    renderView(client)
    await screen.findByText('Heritage')
    fireEvent.click(screen.getByRole('button', { name: /Open Heritage/i }))
    fireEvent.click(screen.getByRole('button', { name: /Open on ertflix.gr/i }))
    await waitFor(() => {
      expect(
        screen.getByText('Could not open this page in your browser'),
      ).toBeTruthy()
      expect(screen.getByRole('button', { name: /Try again/i })).toBeTruthy()
      expect(screen.getByRole('button', { name: /Copy link/i })).toBeTruthy()
    })
    openSpy.mockRestore()
  })
})