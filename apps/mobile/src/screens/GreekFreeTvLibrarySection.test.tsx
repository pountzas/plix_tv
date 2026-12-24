/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer from 'react-test-renderer'
import { describe, expect, it, vi } from 'vitest'
import { GreekFreeTvLibrarySection } from './GreekFreeTvLibrarySection'

vi.mock('../api/client', () => ({
  createClient: () => ({
    listGreekFreeTvChannels: vi.fn().mockRejectedValue(new Error('offline')),
    getContinueWatching: vi.fn().mockResolvedValue([]),
    putOfficialPageProgress: vi.fn(),
  }),
}))

const pairing = {
  baseUrl: 'http://192.168.1.5:32400',
  token: 'tok',
  deviceId: 'phone-1',
  certSha256: 'abc',
}

function wait(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

describe('GreekFreeTvLibrarySection', () => {
  it('shows an error state when the catalog fails', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    let tree: TestRenderer.ReactTestRenderer | undefined
    await TestRenderer.act(async () => {
      tree = TestRenderer.create(
        <QueryClientProvider client={queryClient}>
          <GreekFreeTvLibrarySection
            pairing={pairing}
            watchRegion="GR"
            locale="el-GR"
            onOpenTitle={() => {}}
          />
        </QueryClientProvider>,
      )
    })
    await TestRenderer.act(async () => {
      await wait(50)
    })
    const output = JSON.stringify(tree?.toJSON())
    expect(output).toContain("Couldn't load Greek free TV")
  })
})