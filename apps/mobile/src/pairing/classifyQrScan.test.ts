import {
  buildServerPinQrPayload,
  buildTvSetupQrPayload,
  encodeQrPairingPayload,
} from '@plix/api'
import { describe, expect, test } from 'vitest'
import { classifyQrScan } from './classifyQrScan'

describe('classifyQrScan', () => {
  test('classifies tv-setup payloads', () => {
    const payload = buildTvSetupQrPayload({
      listenUrl: 'http://192.168.1.5:4123/pair',
      secret: 'abcd1234',
      deviceName: 'Living room',
    })
    expect(classifyQrScan(encodeQrPairingPayload(payload))).toEqual({
      kind: 'tv-setup',
      payload,
    })
  })

  test('classifies server-pin payloads', () => {
    const payload = buildServerPinQrPayload({
      baseUrl: 'https://192.168.1.5:32400',
      pin: '123456',
    })
    expect(classifyQrScan(encodeQrPairingPayload(payload))).toEqual({
      kind: 'server-pin',
      payload,
    })
  })

  test('rejects non-plix qr text', () => {
    expect(classifyQrScan('not-json')).toBeNull()
  })
})