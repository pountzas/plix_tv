import { forgetLanProxySession } from '../../web-tv/src/platform/lanProxyEnsure'
import { createLanProxiedFetchWithEnsure } from '../../web-tv/src/platform/lanProxiedFetchWithEnsure'
import { createLanProxiedOpenMediaWithEnsure } from '../../web-tv/src/platform/lanProxiedOpenMediaWithEnsure'
import { warmLanProxyIfPaired } from '../../web-tv/src/platform/warmLanProxyIfPaired'
import type { PlixPlatform, PlatformStorage } from '../../web-tv/src/platform/types'
import { mapKeyCode } from './keys/index'
import { createControlPlaneTvPairListenHost } from '../../web-tv/src/platform/controlPlaneTvPairListenHost'
import { createWebosLanProxyHost } from './lan-proxy-webos-bridge'

type WebOsDeviceInfo =
  | { modelName?: string }
  | ((callback: (info: { modelName?: string }) => void) => void)

type WebOsWindow = Window & {
  webOS?: {
    deviceInfo?: WebOsDeviceInfo
  }
  PalmSystem?: {
    platformBack?: () => void
  }
}

let cachedDeviceName: string | null = null
let deviceInfoPrimed = false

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

function primeWebosDeviceInfo(): void {
  if (deviceInfoPrimed) {
    return
  }
  deviceInfoPrimed = true
  const deviceInfo = (window as WebOsWindow).webOS?.deviceInfo
  if (typeof deviceInfo === 'function') {
    deviceInfo((info) => {
      const modelName = info.modelName
      if (typeof modelName === 'string' && modelName.length > 0) {
        cachedDeviceName = modelName
      }
    })
    return
  }
  if (deviceInfo && typeof deviceInfo === 'object') {
    const modelName = deviceInfo.modelName
    if (typeof modelName === 'string' && modelName.length > 0) {
      cachedDeviceName = modelName
    }
  }
}

export function readWebosDeviceName(): string | null {
  primeWebosDeviceInfo()
  if (cachedDeviceName) {
    return cachedDeviceName
  }
  const deviceInfo = (window as WebOsWindow).webOS?.deviceInfo
  if (deviceInfo && typeof deviceInfo === 'object') {
    const modelName = deviceInfo.modelName
    return typeof modelName === 'string' && modelName.length > 0 ? modelName : null
  }
  return null
}

type WebosKeyHandlerOptions = {
  onRootScreen: () => boolean
  closeApp: () => void
}

export function handleWebosKeyDown(
  event: KeyboardEvent,
  options: WebosKeyHandlerOptions,
): boolean {
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- webOS TV remotes expose keyCode
  const mapped = mapKeyCode('webos', event.keyCode)
  if (!mapped) {
    return false
  }
  if (mapped.action === 'back') {
    event.preventDefault()
    if (options.onRootScreen()) {
      options.closeApp()
    } else {
      window.dispatchEvent(
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- synthetic back for in-app navigation
        new KeyboardEvent('keydown', { keyCode: 27, bubbles: true }),
      )
    }
    return true
  }
  return true
}

function defaultCloseApp(): void {
  const win = window as WebOsWindow
  if (win.PalmSystem?.platformBack) {
    win.PalmSystem.platformBack()
    return
  }
  window.close()
}

let uninstallRemoteHandler: (() => void) | null = null

function installWebosRemoteHandler(
  options: Partial<WebosKeyHandlerOptions> = {},
): () => void {
  const resolved: WebosKeyHandlerOptions = {
    onRootScreen: options.onRootScreen ?? (() => true),
    closeApp: options.closeApp ?? defaultCloseApp,
  }
  const listener = (event: KeyboardEvent) => {
    handleWebosKeyDown(event, resolved)
  }
  window.addEventListener('keydown', listener)
  return () => {
    window.removeEventListener('keydown', listener)
  }
}

const webosLanProxyHost = createWebosLanProxyHost()
const webosTvPairListen = createControlPlaneTvPairListenHost()

export function createWebosPlatform(): PlixPlatform {
  const storage = webStorage()
  return {
    secureFetch: createLanProxiedFetchWithEnsure(
      storage,
      (input, init) => fetch(input, init),
      webosLanProxyHost,
    ),
    openMedia: createLanProxiedOpenMediaWithEnsure(storage, (url) => {
      window.open(url)
    }, webosLanProxyHost),
    getDeviceName: () => readWebosDeviceName() ?? 'webOS TV',
    registerPlatformKeys: () => {
      if (uninstallRemoteHandler) {
        uninstallRemoteHandler()
      }
      uninstallRemoteHandler = installWebosRemoteHandler()
    },
    exitApp: () => {
      defaultCloseApp()
    },
    storage,
    tvPairListen: webosTvPairListen,
  }
}

type WebosBootstrapWindow = Window & {
  __PLIX_PLATFORM__?: PlixPlatform
}

// fallow-ignore-next-line unused-export -- staged IPK calls window.PlixWebosBootstrap.bootstrapWebosPlatform()
export function bootstrapWebosPlatform(): void {
  const platform = createWebosPlatform()
  forgetLanProxySession(platform.storage)
  ;(window as WebosBootstrapWindow).__PLIX_PLATFORM__ = platform
  platform.registerPlatformKeys()
  warmLanProxyIfPaired(platform.storage, webosLanProxyHost)
}

/** Test-only reset for listener idempotency checks. */
export function resetWebosPlatformStateForTests(): void {
  if (uninstallRemoteHandler) {
    uninstallRemoteHandler()
    uninstallRemoteHandler = null
  }
  cachedDeviceName = null
  deviceInfoPrimed = false
}