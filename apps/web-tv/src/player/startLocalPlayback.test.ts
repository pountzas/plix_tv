import { describe, expect, test, vi } from 'vitest'
import type { PlixApiClient } from '@plix/api'
import { startLocalPlaybackSession } from './startLocalPlayback'

describe('startLocalPlaybackSession', () => {
  test('maps session response and appends access ticket', async () => {
    const client = {
      createPlaybackSession: vi.fn().mockResolvedValue({
        mode: 'direct_play',
        url: '/stream/abc',
        reason: null,
        sessionId: 'sess-1',
      }),
    } as unknown as PlixApiClient

    const plan = await startLocalPlaybackSession({
      client,
      baseUrl: 'https://192.168.1.5:32400',
      mediaId: 'm1',
      mediaKind: 'movie',
      capabilities: { video: ['h264'], audio: ['aac'], containers: ['mp4'] },
      accessTicket: 'ticket-1',
    })

    expect(plan).toEqual({
      kind: 'ready',
      streamUrl:
        'https://192.168.1.5:32400/stream/abc?accessTicket=ticket-1',
      sessionId: 'sess-1',
      playbackMode: 'direct_play',
      usesHls: false,
    })
  })
})