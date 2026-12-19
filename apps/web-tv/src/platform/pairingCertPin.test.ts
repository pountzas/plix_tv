import { describe, expect, test } from 'vitest'
import { createMemoryPlatformStorage } from './tests/memoryStorage'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import {
  loadStoredCertPin,
  persistPairingCertPin,
  reconcilePairingCertPin,
} from './pairingCertPin'

const PIN_A = 'a'.repeat(64)
const PIN_B = 'b'.repeat(64)

describe('pairingCertPin', () => {
  test('persistPairingCertPin stores pin after TOFU', () => {
    const storage = createMemoryPlatformStorage()
    persistPairingCertPin(storage, {
      responseCertSha256: PIN_A,
      observedPeerCertSha256: PIN_A,
      trustOnFirstUse: true,
    })
    expect(storage.getItem(PLIX_STORAGE_KEYS.pairingCertSha256)).toBe(PIN_A)
  })

  test('persistPairingCertPin refuses mismatch', () => {
    const storage = createMemoryPlatformStorage()
    expect(() => {
      persistPairingCertPin(storage, {
        responseCertSha256: PIN_A,
        observedPeerCertSha256: PIN_B,
        trustOnFirstUse: true,
      })
    }).toThrow(/pin mismatch/)
  })

  test('reconcilePairingCertPin refuses second server after pin stored', () => {
    const storage = createMemoryPlatformStorage()
    storage.setItem(PLIX_STORAGE_KEYS.pairingCertSha256, PIN_A)
    expect(
      reconcilePairingCertPin(storage, {
        responseCertSha256: PIN_B,
        observedPeerCertSha256: PIN_B,
      }),
    ).toEqual({ ok: false, reason: 'mismatch' })
  })

  test('loadStoredCertPin returns null when unset', () => {
    const storage = createMemoryPlatformStorage()
    expect(loadStoredCertPin(storage)).toBeNull()
  })
})