import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PlixClient } from '../api/types'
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
      expect(putOfficialPageProgress).toHaveBeenCalledWith('gftv:demo', {
        opened: true,
      })
      expect(openExternalUrl).toHaveBeenCalledWith(
        'https://www.ertflix.gr/en/vod/heritage-1',
      )
    })
  })
})