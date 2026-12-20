import { describe, expect, test } from 'vitest'
import {
  buildServerPinQrPayload,
  buildTvSetupQrPayload,
  encodeQrPairingPayload,
  parseQrPairingJson,
  parseServerPinQrPayload,
  parseTvPairPushBody,
  parseTvSetupQrPayload,
} from './qrPairing.js'

describe('qrPairing payloads', () => {
  test('tv-setup round trip', () => {
    const payload = buildTvSetupQrPayload({
      listenUrl: 'http://192.168.1.20:38400/pair',
      secret: 'abcdefgh',
      deviceName: 'Living room TV',
    })
    expect(parseTvSetupQrPayload(payload)).toEqual(payload)
    expect(parseQrPairingJson(encodeQrPairingPayload(payload))).toEqual(payload)
  })

  test('rejects non-http listenUrl and wrong kind', () => {
    expect(
      parseTvSetupQrPayload({
        v: 1,
        kind: 'tv-setup',
        listenUrl: 'ftp://192.168.1.1/pair',
        secret: 'abcdefgh',
        deviceName: 'TV',
      }),
    ).toBeNull()
    expect(
      parseTvSetupQrPayload({
        v: 1,
        kind: 'server-pin',
        listenUrl: 'http://192.168.1.1/pair',
        secret: 'abcdefgh',
        deviceName: 'TV',
      }),
    ).toBeNull()
  })

  test('server-pin round trip', () => {
    const payload = buildServerPinQrPayload({
      baseUrl: 'https://192.168.1.5:32400',
      pin: '123456',
    })
    expect(parseServerPinQrPayload(payload)).toEqual(payload)
    expect(parseQrPairingJson(encodeQrPairingPayload(payload))).toEqual(payload)
  })

  test('parseTvPairPushBody checks secret and pin', () => {
    const ok = parseTvPairPushBody(
      {
        secret: 'same-secret',
        baseUrl: 'https://192.168.1.5:32400',
        pin: '654321',
        certSha256: 'a'.repeat(64),
      },
      'same-secret',
    )
    expect(ok).toEqual({
      secret: 'same-secret',
      baseUrl: 'https://192.168.1.5:32400',
      pin: '654321',
      certSha256: 'a'.repeat(64),
    })
    expect(
      parseTvPairPushBody(
        { secret: 'wrong', baseUrl: 'https://x', pin: '123456' },
        'same-secret',
      ),
    ).toBeNull()
  })
})