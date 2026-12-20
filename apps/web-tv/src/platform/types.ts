import type { TvPairListenHost } from './tvPairListenHost'

export type PlatformStorage = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

export type SecureFetchInit = RequestInit & {
  url: string
}

export type PlixPlatform = {
  secureFetch: (init: SecureFetchInit) => Promise<Response>
  openMedia: (url: string) => void
  getDeviceName: () => string | null
  registerPlatformKeys: () => void
  exitApp: () => void
  storage: PlatformStorage
  tvPairListen?: TvPairListenHost
}