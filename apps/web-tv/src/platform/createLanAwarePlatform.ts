import { createLanProxiedFetch } from './lanProxiedFetch'
import { createLanProxiedOpenMedia } from './lanProxiedOpenMedia'
import type { PlixPlatform, PlatformStorage } from './types'

export function createLanAwarePlatform(parts: {
  storage: PlatformStorage
  fetchImpl?: typeof fetch
  openMediaImpl: (url: string) => void
  getDeviceName: () => string | null
  registerPlatformKeys: () => void
  exitApp: () => void
}): PlixPlatform {
  const fetchImpl = parts.fetchImpl ?? fetch
  return {
    storage: parts.storage,
    getDeviceName: parts.getDeviceName,
    registerPlatformKeys: parts.registerPlatformKeys,
    exitApp: parts.exitApp,
    secureFetch: createLanProxiedFetch(parts.storage, fetchImpl),
    openMedia: createLanProxiedOpenMedia(parts.storage, parts.openMediaImpl),
  }
}