import { describe, expect, test, vi } from 'vitest'
import { buildTvSetupQrPayload } from '@plix/api'
import { pushTvSetupFromPhone } from './pushTvSetupFromPhone'

describe('pushTvSetupFromPhone', () => {
  test('starts pairing then POSTs pin to listenUrl', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    const client = {
      startPairing: vi.fn().mockResolvedValue({ pin: '123456' }),
    }
    const payload = buildTvSetupQrPayload({
      listenUrl: 'http://192.168.1.20:38400/pair',
      secret: 'abcdefgh',
      deviceName: 'TV',
    })
    await pushTvSetupFromPhone({
      payload,
      baseUrl: 'https://192.168.1.5:32400',
      client,
      fetchImpl,
      certSha256: 'a'.repeat(64),
    })
    expect(client.startPairing).toHaveBeenCalledTimes(1)
    expect(fetchImpl).toHaveBeenCalledWith(
      payload.listenUrl,
      expect.objectContaining({ method: 'POST' }),
    )
    const body = JSON.parse(
      (fetchImpl.mock.calls[0] as [string, RequestInit])[1].body as string,
    ) as Record<string, string>
    expect(body.pin).toBe('123456')
    expect(body.baseUrl).toBe('https://192.168.1.5:32400')
    expect(body.secret).toBe('abcdefgh')
  })
})