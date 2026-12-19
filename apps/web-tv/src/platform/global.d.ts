import type { PlixPlatform } from './types'

declare global {
  interface Window {
    __PLIX_PLATFORM__?: PlixPlatform
    tizen?: unknown
  }
}

export {}