import { describe, expect, test, vi } from 'vitest'
import {
  ensureLanProxyForPairing,
  forgetLanProxySession,
  type LanProxyHost,
} from './lanProxyEnsure'
import { resetLanProxyMemoryCacheForTests } from './lanProxyMemoryCache'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import { createMemoryPlatformStorage } from './tests/memoryStorage'

describe('ensureLanProxyForPairing', () => {
  test('re-ensures when upstream or pin changes instead of reusing memory cache', async () => {
    resetLanProxyMemoryCacheForTests()
    const storage = createMemoryPlatformStorage()
    storage.setItem(PLIX_STORAGE_KEYS.pairingBaseUrl, 'https://192.168.1.5:32400')
    storage.setItem(PLIX_STORAGE_KEYS.pairingCertSha256, 'a'.repeat(64))
    const host: LanProxyHost = {
      ensureProxy: vi
        .fn()
        .mockResolvedValueOnce({ proxyBaseUrl: 'http://127.0.0.1:40001' })
        .mockResolvedValueOnce({ proxyBaseUrl: 'http://127.0.0.1:40002' }),
    }

    const first = await ensureLanProxyForPairing(storage, host)
    storage.setItem(PLIX_STORAGE_KEYS.pairingCertSha256, 'b'.repeat(64))
    const second = await ensureLanProxyForPairing(storage, host)

    expect(first).toBe('http://127.0.0.1:40001')
    expect(second).toBe('http://127.0.0.1:40002')
    expect(host.ensureProxy).toHaveBeenCalledTimes(2)
  })

  test('forgetLanProxySession clears legacy localStorage key', () => {
    resetLanProxyMemoryCacheForTests()
    const storage = createMemoryPlatformStorage()
    storage.setItem(PLIX_STORAGE_KEYS.legacyLanProxyBaseUrl, 'http://127.0.0.1:1')
    forgetLanProxySession(storage)
    expect(storage.getItem(PLIX_STORAGE_KEYS.legacyLanProxyBaseUrl)).toBeNull()
  })
})