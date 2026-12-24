import { describe, expect, test } from 'vitest'
import { buildServerPinQrPayload } from '@plix/api'
import { applyServerPinQrScan } from './applyServerPinQr'

describe('applyServerPinQr', () => {
  test('fills baseUrl and pin from server-pin payload', () => {
    const payload = buildServerPinQrPayload({
      baseUrl: 'https://192.168.1.5:32400',
      pin: '123456',
    })
    expect(applyServerPinQrScan(JSON.stringify(payload))).toEqual({
      baseUrl: 'https://192.168.1.5:32400',
      pin: '123456',
    })
  })
})