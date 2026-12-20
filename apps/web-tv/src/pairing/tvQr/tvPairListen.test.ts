import { describe, expect, test } from 'vitest'
import { startTvPairListenServer } from '../../platform/node/startTvPairListenServer'
import type { TvPairPushBody } from '@plix/api'

describe('tv pair listen server', () => {
  test('accepts a valid push then closes after handler resolves', async () => {
    const secret = 'supersecret1'
  let received: TvPairPushBody | null = null
    const session = await startTvPairListenServer({
      secret,
      expiresAtMs: Date.now() + 60_000,
      host: '127.0.0.1',
      lanIp: '127.0.0.1',
      onPush: async (body) => {
        received = body
      },
    })
    const mismatch = await fetch(session.listenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: 'wrong', baseUrl: 'https://x', pin: '123456' }),
    })
    expect(mismatch.status).toBe(403)
    const response = await fetch(session.listenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        secret,
        baseUrl: 'https://192.168.1.5:32400',
        pin: '123456',
        certSha256: 'a'.repeat(64),
      }),
    })
    expect(response.status).toBe(204)
    expect(received).toEqual({
      secret,
      baseUrl: 'https://192.168.1.5:32400',
      pin: '123456',
      certSha256: 'a'.repeat(64),
    })
    const replay = await fetch(session.listenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        secret,
        baseUrl: 'https://192.168.1.5:32400',
        pin: '123456',
        certSha256: 'a'.repeat(64),
      }),
    })
    expect(replay.status).toBe(410)
    await session.close()
  })
})