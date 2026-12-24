import { PlixHttpError } from '@plix/api'
import { describe, expect, test, vi } from 'vitest'
import { PLIX_STORAGE_KEYS } from '../../platform/storageKeys'
import { createMemoryPlatformStorage } from '../../platform/tests/memoryStorage'
import {
  UnpairServerError,
  clearLocalPairing,
  unpairFromServer,
} from './settingsUnpair'

describe('settingsUnpair', () => {
  test('clearLocalPairing removes pairing keys', () => {
    const storage = createMemoryPlatformStorage()
    storage.setItem('plix.pairing.baseUrl', 'https://192.168.1.5:32400')
    storage.setItem('plix.pairing.token', 'secret-token')
    storage.setItem(PLIX_STORAGE_KEYS.pairingDeviceId, 'dev-tv')
    storage.setItem('plix.pairing.certSha256', 'a'.repeat(64))

    clearLocalPairing(storage)

    expect(storage.getItem('plix.pairing.baseUrl')).toBeNull()
    expect(storage.getItem('plix.pairing.token')).toBeNull()
    expect(storage.getItem(PLIX_STORAGE_KEYS.pairingDeviceId)).toBeNull()
    expect(storage.getItem('plix.pairing.certSha256')).toBeNull()
  })

  test('unpairFromServer deletes device then clears store on success', async () => {
    const storage = createMemoryPlatformStorage()
    storage.setItem('plix.pairing.token', 'secret-token')
    const deleteDevice = vi.fn(async () => undefined)

    await unpairFromServer({
      deviceId: 'dev-tv',
      deleteDevice,
      storage,
    })

    expect(deleteDevice).toHaveBeenCalledWith('dev-tv')
    expect(storage.getItem('plix.pairing.token')).toBeNull()
  })

  test('unpairFromServer clears store when delete returns 401', async () => {
    const storage = createMemoryPlatformStorage()
    storage.setItem('plix.pairing.token', 'secret-token')
    const deleteDevice = vi.fn(async () => {
      throw new PlixHttpError(401)
    })

    await unpairFromServer({
      deviceId: 'dev-tv',
      deleteDevice,
      storage,
    })

    expect(storage.getItem('plix.pairing.token')).toBeNull()
  })

  test('unpairFromServer clears store when delete returns 404', async () => {
    const storage = createMemoryPlatformStorage()
    storage.setItem('plix.pairing.token', 'secret-token')
    const deleteDevice = vi.fn(async () => {
      throw new PlixHttpError(404)
    })

    await unpairFromServer({
      deviceId: 'dev-tv',
      deleteDevice,
      storage,
    })

    expect(storage.getItem('plix.pairing.token')).toBeNull()
  })

  test('unpairFromServer throws UnpairServerError on 500 and keeps pairing', async () => {
    const storage = createMemoryPlatformStorage()
    storage.setItem('plix.pairing.token', 'secret-token')
    const deleteDevice = vi.fn(async () => {
      throw new PlixHttpError(500)
    })

    await expect(
      unpairFromServer({
        deviceId: 'dev-tv',
        deleteDevice,
        storage,
      }),
    ).rejects.toBeInstanceOf(UnpairServerError)

    expect(storage.getItem('plix.pairing.token')).toBe('secret-token')
  })
})