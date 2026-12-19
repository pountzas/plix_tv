import { forgetLanProxySession } from '../../web-tv/src/platform/lanProxyEnsure'
import { createLanProxiedFetchWithEnsure } from '../../web-tv/src/platform/lanProxiedFetchWithEnsure'
import { createLanProxiedOpenMediaWithEnsure } from '../../web-tv/src/platform/lanProxiedOpenMediaWithEnsure'
import { warmLanProxyIfPaired } from '../../web-tv/src/platform/warmLanProxyIfPaired'
import type { PlixPlatform, PlatformStorage } from '../../web-tv/src/platform/types'
import { installPlixLanProxyNative } from './install-plix-lan-proxy-native'
import { createControlPlaneTvPairListenHost } from '../../web-tv/src/platform/controlPlaneTvPairListenHost'
import { createTizenLanProxyHost } from './lan-proxy-tizen-bridge'

/** Names passed to `registerKeyBatch` / `registerKey` (not mandatory system keys). */
export const TIZEN_REGISTER_KEY_NAMES = [
  'MediaPlay',
  'MediaPause',
  'MediaPlayPause',
  'MediaStop',
  'MediaRewind',
  'MediaFastForward',
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
] as const

/** `tvinputdevice` names that must never be registered (system-reserved). */
export const TIZEN_MANDATORY_REGISTER_KEY_NAMES = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Return',
  'Enter',
  'Back',
] as const

type TizenTvInputDevice = {
  registerKeyBatch?: (keys: string[]) => void
  registerKey: (key: string) => void
}

type TizenApplication = {
  exit: () => void
}

type TizenNamespace = {
  tvinputdevice: TizenTvInputDevice
  application: {
    getCurrentApplication: () => TizenApplication
  }
  systeminfo?: {
    getCapability?: (key: string) => string | undefined
  }
}

type TizenWindow = Window & {
  __PLIX_PLATFORM__?: PlixPlatform
  tizen?: TizenNamespace
}

let tizenKeysRegistered = false

/** Vitest-only reset for idempotency guards between cases. */
export function resetTizenKeyRegistrationForTests(): void {
  tizenKeysRegistered = false
}

function tizenApi(): TizenNamespace | undefined {
  return (window as TizenWindow).tizen
}

function webStorage(): PlatformStorage {
  return {
    getItem: (key) => window.localStorage.getItem(key),
    setItem: (key, value) => {
      window.localStorage.setItem(key, value)
    },
    removeItem: (key) => {
      window.localStorage.removeItem(key)
    },
  }
}

function registerKeysOneByOne(device: TizenTvInputDevice, names: string[]): void {
  for (const name of names) {
    try {
      device.registerKey(name)
    } catch {
      // Single-key registration can fail on older firmware; continue with the rest.
    }
  }
}

export function registerTizenKeys(): void {
  if (tizenKeysRegistered) {
    return
  }
  const device = tizenApi()?.tvinputdevice
  if (!device) {
    return
  }
  const names = [...TIZEN_REGISTER_KEY_NAMES]
  if (typeof device.registerKeyBatch === 'function') {
    try {
      device.registerKeyBatch(names)
      tizenKeysRegistered = true
      return
    } catch {
      registerKeysOneByOne(device, names)
      tizenKeysRegistered = true
      return
    }
  }
  registerKeysOneByOne(device, names)
  tizenKeysRegistered = true
}

const tizenLanProxyHost = createTizenLanProxyHost()
const tizenTvPairListen = createControlPlaneTvPairListenHost()

export function createTizenPlatform(): PlixPlatform {
  const storage = webStorage()
  return {
    secureFetch: createLanProxiedFetchWithEnsure(
      storage,
      (input, init) => fetch(input, init),
      tizenLanProxyHost,
    ),
    openMedia: createLanProxiedOpenMediaWithEnsure(storage, (_url) => {}, tizenLanProxyHost),
    getDeviceName: () => {
      try {
        const model = tizenApi()?.systeminfo?.getCapability?.(
          'http://tizen.org/system/model_name',
        )
        if (typeof model === 'string' && model.trim().length > 0) {
          return model.trim()
        }
      } catch {
        return null
      }
      return null
    },
    registerPlatformKeys: () => {
      registerTizenKeys()
    },
    exitApp: () => {
      try {
        const app = tizenApi()?.application.getCurrentApplication()
        app?.exit()
      } catch {
        // TV may reject exit while a system UI is open.
      }
    },
    storage,
    tvPairListen: tizenTvPairListen,
  }
}

export function bootstrapTizenPlatform(): void {
  installPlixLanProxyNative()
  const platform = createTizenPlatform()
  forgetLanProxySession(platform.storage)
  ;(window as TizenWindow).__PLIX_PLATFORM__ = platform
  platform.registerPlatformKeys()
  warmLanProxyIfPaired(platform.storage, tizenLanProxyHost)
}