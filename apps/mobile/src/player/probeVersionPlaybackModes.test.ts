import { expect, test, vi } from 'vitest'
import type { MediaVersionDto, PlixClient } from '../api/types'
import { probeVersionPlaybackModes } from './probeVersionPlaybackModes'

const versions: MediaVersionDto[] = [
  {
    id: 'file-bad',
    label: 'Broken',
    height: null,
    edition: null,
    fileName: 'bad.mkv',
  },
  {
    id: 'file-ok',
    label: '1080p',
    height: 1080,
    edition: null,
    fileName: 'ok.mkv',
  },
]

test('probeVersionPlaybackModes marks a failed session probe as unavailable', async () => {
  const client = {
    createPlaybackSession: vi
      .fn()
      .mockRejectedValueOnce(new Error('HTTP 404'))
      .mockResolvedValueOnce({
        mode: 'direct_play',
        url: '/x',
        reason: null,
        sessionId: 'probe-ok',
      }),
    deletePlaybackSession: vi.fn().mockResolvedValue(undefined),
  } satisfies Pick<PlixClient, 'createPlaybackSession' | 'deletePlaybackSession'>

  const modes = await probeVersionPlaybackModes(
    client as unknown as PlixClient,
    versions,
    'movie',
  )

  expect(modes.get('file-bad')).toBe('unavailable')
  expect(modes.get('file-ok')).toBe('direct_play')
  expect(client.deletePlaybackSession).toHaveBeenCalledWith('probe-ok')
})