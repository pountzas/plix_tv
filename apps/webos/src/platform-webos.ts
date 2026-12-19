import type { PlixPlatform, PlatformStorage } from '../../web-tv/src/platform/types'
import { mapKeyCode } from './keys/index'

type WebOsWindow = Window & {
  webOS?: {
    deviceInfo?: { modelName?: string }
  }
  PalmSystem?: {
    platformBack?: () => void
  }
}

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

export function readWebosDeviceName(): string | null {
  const webOS = (window as WebOsWindow).webOS
  const modelName = webOS?.deviceInfo?.modelName
  return typeof modelName === 'string' && modelName.length > 0 ? modelName : null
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
  event.preventDefault()
  if (mapped.action === 'back') {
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
      installWebosRemoteHandler()
    },
    exitApp: () => {
      defaultCloseApp()
    },
    storage: memoryStorage(),
  }
}