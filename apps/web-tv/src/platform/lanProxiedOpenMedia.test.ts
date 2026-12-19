import { describe, expect, test } from 'vitest'
import { createLanProxiedOpenMedia } from './lanProxiedOpenMedia'
import { createMemoryPlatformStorage } from './tests/memoryStorage'
import { PLIX_STORAGE_KEYS } from './storageKeys'

describe('createLanProxiedOpenMedia', () => {
  test('rewrites upstream media URL for loopback playback', () => {
    const storage = createMemoryPlatformStorage()
    storage.setItem(
      PLIX_STORAGE_KEYS.pairingBaseUrl,
      'https://192.168.1.5:32400',
    )
    storage.setItem(PLIX_STORAGE_KEYS.lanProxyBaseUrl, 'http://127.0.0.1:41234')
    const opened: string[] = []
    const openMedia = createLanProxiedOpenMedia(storage, (url) => {
      opened.push(url)
    })

    openMedia('https://192.168.1.5:32400/media/stream/abc')

    expect(opened).toEqual([
      'http://127.0.0.1:41234/media/stream/abc',
    ])
  })
})