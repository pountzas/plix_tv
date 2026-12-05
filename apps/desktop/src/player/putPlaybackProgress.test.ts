import { afterEach, describe, expect, it, vi } from 'vitest'
import { putPlaybackProgress } from './putPlaybackProgress'

describe('putPlaybackProgress', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('PUTs positionMs and optional durationMs', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)

    await putPlaybackProgress('http://127.0.0.1:32400', 'movie-1', 42_000, 120_000)

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/progress/movie-1',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ positionMs: 42_000, durationMs: 120_000 }),
      }),
    )
  })
})