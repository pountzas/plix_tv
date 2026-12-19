import type { PlixPlatform, PlatformStorage } from '../../web-tv/src/platform/types'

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
  tizen?: TizenNamespace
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

export function registerTizenKeys(): void {
  const device = tizenApi()?.tvinputdevice
  if (!device) {
    return
  }
  const names = [...TIZEN_REGISTER_KEY_NAMES]
  if (typeof device.registerKeyBatch === 'function') {
    device.registerKeyBatch(names)
    return
  }
  for (const name of names) {
    device.registerKey(name)
  }
}

export function createTizenPlatform(): PlixPlatform {
  return {
    secureFetch: async (init) => fetch(init.url, init),
    openMedia: (_url) => {},
    getDeviceName: () => {
      const model = tizenApi()?.systeminfo?.getCapability?.(
        'http://tizen.org/system/model_name',
      )
      if (typeof model === 'string' && model.trim().length > 0) {
        return model.trim()
      }
      return null
    },
    registerPlatformKeys: () => {
      registerTizenKeys()
    },
    exitApp: () => {
      tizenApi()?.application.getCurrentApplication().exit()
    },
    storage: webStorage(),
  }
}

export function bootstrapTizenPlatform(): void {
  const platform = createTizenPlatform()
  window.__PLIX_PLATFORM__ = platform
  platform.registerPlatformKeys()
}