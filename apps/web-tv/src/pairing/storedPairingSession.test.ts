import { describe, expect, test } from 'vitest'
import { createMemoryPlatformStorage } from '../platform/tests/memoryStorage'
import { PLIX_STORAGE_KEYS } from '../platform/storageKeys'
import { clearStoredPairingSession, readStoredPairingSession, saveStoredPairingSession } from './storedPairingSession'

describe('storedPairingSession', () => {
  test('read returns null until all fields exist', () => {
    const storage = createMemoryPlatformStorage()
    expect(readStoredPairingSession(storage)).toBeNull()
    saveStoredPairingSession(storage, {
      baseUrl: 'https://192.168.1.5:32400',
      token: 'secret-token',
      deviceId: 'dev-1',
    })
    storage.setItem(PLIX_STORAGE_KEYS.pairingCertSha256, 'a'.repeat(64))
    expect(readStoredPairingSession(storage)?.deviceId).toBe('dev-1')
  })

  test('clears session when cert pin is malformed', () => {
    const storage = createMemoryPlatformStorage()
    saveStoredPairingSession(storage, {
      baseUrl: 'https://192.168.1.5:32400',
      token: 'secret-token',
      deviceId: 'dev-1',
    })
    storage.setItem(PLIX_STORAGE_KEYS.pairingCertSha256, 'not-a-valid-pin')
    expect(readStoredPairingSession(storage)).toBeNull()
    expect(storage.getItem(PLIX_STORAGE_KEYS.pairingToken)).toBeNull()
  })

  test('clear removes pairing keys', () => {
    const storage = createMemoryPlatformStorage()
    saveStoredPairingSession(storage, {
      baseUrl: 'https://192.168.1.5:32400',
      token: 'secret-token',
      deviceId: 'dev-1',
    })
    storage.setItem(PLIX_STORAGE_KEYS.pairingCertSha256, 'a'.repeat(64))
    clearStoredPairingSession(storage)
    expect(readStoredPairingSession(storage)).toBeNull()
  })
})