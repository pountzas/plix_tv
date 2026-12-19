import { describe, expect, test } from 'vitest'
import { buildCompletePairingRequest } from './pairingRequest'

describe('buildCompletePairingRequest', () => {
  test('posts tv deviceKind with pin and name', () => {
    expect(buildCompletePairingRequest('123456', 'Living room TV')).toEqual({
      pin: '123456',
      deviceName: 'Living room TV',
      deviceKind: 'tv',
    })
  })
})