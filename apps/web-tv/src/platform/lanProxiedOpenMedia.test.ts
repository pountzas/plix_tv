import { describe, expect, test, vi } from 'vitest'
import type { LanProxyHost } from './lanProxyEnsure'
import { createLanProxiedOpenMediaWithEnsure } from './lanProxiedOpenMediaWithEnsure'
import { resetLanProxyMemoryCacheForTests } from './lanProxyMemoryCache'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import { createMemoryPlatformStorage } from './tests/memoryStorage'

describe('createLanProxiedOpenMediaWithEnsure', () => {
  test('ensures proxy before rewriting upstream media URL', async () => {
    resetLanProxyMemoryCacheForTests()
    const storage = createMemoryPlatformStorage()
    storage.setItem(
      PLIX_STORAGE_KEYS.pairingBaseUrl,
      'https://192.168.1.5:32400',
    )
    storage.setItem(PLIX_STORAGE_KEYS.pairingCertSha256, 'a'.repeat(64))
    const host: LanProxyHost = {
      ensureProxy: vi.fn().mockResolvedValue({
        proxyBaseUrl: 'http://127.0.0.1:41234',
      }),
    }
    const opened: string[] = []
    const openMedia = createLanProxiedOpenMediaWithEnsure(storage, (url) => {
      opened.push(url)
    }, host)

    openMedia('https://192.168.1.5:32400/media/stream/abc')
    await vi.waitFor(() => {
      expect(opened.length).toBe(1)
    })

    expect(host.ensureProxy).toHaveBeenCalled()
    expect(opened).toEqual([
      'http://127.0.0.1:41234/media/stream/abc',
    ])
  })

  test('recovers the queue after ensureProxy rejects so a later openMedia still runs', async () => {
    resetLanProxyMemoryCacheForTests()
    const storage = createMemoryPlatformStorage()
    storage.setItem(
      PLIX_STORAGE_KEYS.pairingBaseUrl,
      'https://192.168.1.5:32400',
    )
    storage.setItem(PLIX_STORAGE_KEYS.pairingCertSha256, 'a'.repeat(64))
    const host: LanProxyHost = {
      ensureProxy: vi
        .fn()
        .mockRejectedValueOnce(new Error('proxy start failed'))
        .mockResolvedValueOnce({ proxyBaseUrl: 'http://127.0.0.1:41234' }),
    }
    const opened: string[] = []
    const openMedia = createLanProxiedOpenMediaWithEnsure(storage, (url) => {
      opened.push(url)
    }, host)

    openMedia('https://192.168.1.5:32400/media/fail')
    openMedia('https://192.168.1.5:32400/media/ok')

    await vi.waitFor(() => {
      expect(opened).toEqual(['http://127.0.0.1:41234/media/ok'])
    })
    expect(host.ensureProxy).toHaveBeenCalledTimes(2)
  })
})