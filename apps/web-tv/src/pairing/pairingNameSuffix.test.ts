import { describe, expect, test } from 'vitest'
import { pairingNameSuffix } from './pairingNameSuffix'

describe('pairingNameSuffix', () => {
  test('default random produces four hex chars', () => {
    expect(pairingNameSuffix()).toMatch(/^[0-9a-f]{4}$/)
  })

  test('returns four hex chars from injected random', () => {
    const values = [0, 1, 2, 3]
    let index = 0
    expect(
      pairingNameSuffix(() => {
        const value = values[index] ?? 0
        index += 1
        return value
      }),
    ).toBe('0123')
  })
})