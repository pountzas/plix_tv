import { describe, expect, test, vi } from 'vitest'
import { createLanProxiedFetch } from './lanProxiedFetch'
import { writeActiveLanProxyBaseUrl } from './lanProxyMemoryCache'
import { resetLanProxyMemoryCacheForTests } from './lanProxyMemoryCache'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import { createMemoryPlatformStorage } from './tests/memoryStorage'

describe('createLanProxiedFetch', () => {
  test('rewrites paired LAN HTTPS URL through in-memory proxy base', async () => {
    resetLanProxyMemoryCacheForTests()
    const storage = createMemoryPlatformStorage()
    storage.setItem(
      PLIX_STORAGE_KEYS.pairingBaseUrl,
      'https://192.168.1.5:32400',
    )
    writeActiveLanProxyBaseUrl(
      'https://192.168.1.5:32400',
      'a'.repeat(64),
      'http://127.0.0.1:41234',
    )
    const fetchImpl = vi.fn().mockResolvedValue(new Response('ok'))
    const secureFetch = createLanProxiedFetch(storage, fetchImpl)

    await secureFetch({ url: 'https://192.168.1.5:32400/api/v1/foo' })

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://127.0.0.1:41234/api/v1/foo',
      expect.any(Object),
    )
  })

  test('leaves non-LAN HTTPS URLs unchanged', async () => {
    resetLanProxyMemoryCacheForTests()
    const storage = createMemoryPlatformStorage()
    storage.setItem(
      PLIX_STORAGE_KEYS.pairingBaseUrl,
      'https://192.168.1.5:32400',
    )
    writeActiveLanProxyBaseUrl(
      'https://192.168.1.5:32400',
      'a'.repeat(64),
      'http://127.0.0.1:41234',
    )
    const fetchImpl = vi.fn().mockResolvedValue(new Response('ok'))
    const secureFetch = createLanProxiedFetch(storage, fetchImpl)

    await secureFetch({ url: 'https://example.com/api' })

    expect(fetchImpl).toHaveBeenCalledWith(
      'https://example.com/api',
      expect.any(Object),
    )
  })
})