import type { PlixPlatform, PlatformStorage } from '../../web-tv/src/platform/types'
import { mapKeyCode } from './keys/index'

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

// fallow-ignore-start code-duplication -- matches web-tv browserPlatform in-memory stub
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
// fallow-ignore-end code-duplication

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

export function createWebosPlatform(): PlixPlatform {
  return {
    secureFetch: async (init) => fetch(init.url, init),
    openMedia: (url) => {
      window.open(url)
    },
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
    storage: memoryStorage(),
  }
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