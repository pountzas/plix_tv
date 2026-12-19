import { describe, expect, test, vi } from 'vitest'
import { createLanProxiedFetch } from './lanProxiedFetch'
import { createMemoryPlatformStorage } from './tests/memoryStorage'
import { PLIX_STORAGE_KEYS } from './storageKeys'

describe('createLanProxiedFetch', () => {
  test('rewrites LAN HTTPS to loopback proxy base', async () => {
    const storage = createMemoryPlatformStorage()
    storage.setItem(
      PLIX_STORAGE_KEYS.pairingBaseUrl,
      'https://192.168.1.5:32400',
    )
    storage.setItem(PLIX_STORAGE_KEYS.lanProxyBaseUrl, 'http://127.0.0.1:41234')
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok'))
    const secureFetch = createLanProxiedFetch(storage, fetchMock)

    await secureFetch({
      url: 'https://192.168.1.5:32400/api/movies',
      method: 'GET',
    })

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:41234/api/movies',
      expect.objectContaining({ method: 'GET' }),
    )
  })

  test('leaves unrelated URLs untouched', async () => {
    const storage = createMemoryPlatformStorage()
    storage.setItem(
      PLIX_STORAGE_KEYS.pairingBaseUrl,
      'https://192.168.1.5:32400',
    )
    storage.setItem(PLIX_STORAGE_KEYS.lanProxyBaseUrl, 'http://127.0.0.1:41234')
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok'))
    const secureFetch = createLanProxiedFetch(storage, fetchMock)

    await secureFetch({ url: 'https://cdn.example.test/poster.jpg' })

    expect(fetchMock).toHaveBeenCalledWith(
      'https://cdn.example.test/poster.jpg',
      expect.any(Object),
    )
  })
})