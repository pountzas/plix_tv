/* eslint-disable @typescript-eslint/consistent-type-definitions -- ambient Window merge */
import type { PlixPlatform } from './types'

declare global {
  interface Window {
    __PLIX_PLATFORM__?: PlixPlatform
    tizen?: unknown
    webOS?: unknown
    PalmSystem?: unknown
  }
}

export {}