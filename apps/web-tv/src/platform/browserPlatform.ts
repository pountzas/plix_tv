import type { PlixPlatform, PlatformStorage } from './types'

function memoryStorage(): PlatformStorage {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

export function createBrowserPlatform(): PlixPlatform {
  return {
    secureFetch: async (init) => fetch(init.url, init),
    openMedia: (_url) => {},
    getDeviceName: () => 'Web TV (browser)',
    registerPlatformKeys: () => {},
    exitApp: () => {},
    storage: memoryStorage(),
  }
}