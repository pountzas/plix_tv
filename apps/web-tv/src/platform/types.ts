export type PlatformStorage = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

export type SecureFetchInit = RequestInit & {
  url: string
}

declare global {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- ambient merge
  interface Window {
    __PLIX_PLATFORM__?: PlixPlatform
    tizen?: unknown
  }
}

export type PlixPlatform = {
  secureFetch: (init: SecureFetchInit) => Promise<Response>
  openMedia: (url: string) => void
  getDeviceName: () => string | null
  registerPlatformKeys: () => void
  exitApp: () => void
  storage: PlatformStorage
}