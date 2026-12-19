import type { LanProxyStartOptions } from '../../web-tv/src/platform/lanProxyEnsure'
import {
  startTizenLanProxyViaControl,
  waitForTizenLanProxyControl,
} from './lan-proxy-tizen-control-client'

export const PLIX_TIZEN_LAN_PROXY_SERVICE_APP_ID =
  'PLACEHOLDER.lanpinnedproxy'

type TizenApplicationNamespace = {
  launch: (
    appId: string,
    success?: () => void,
    error?: (error: Error) => void,
  ) => void
}

type TizenNamespace = {
  application: TizenApplicationNamespace
}

type InstallWindow = Window & {
  plixLanProxyNative?: {
    start: (
      options: LanProxyStartOptions,
    ) => { proxyBaseUrl: string } | Promise<{ proxyBaseUrl: string }>
  }
  tizen?: TizenNamespace
}

let serviceLaunchAttempted = false

function launchLanProxyServiceIfNeeded(): Promise<void> {
  const tizen = (window as InstallWindow).tizen
  const launch = tizen?.application.launch
  if (typeof launch !== 'function') {
    return Promise.resolve()
  }
  if (serviceLaunchAttempted) {
    return Promise.resolve()
  }
  serviceLaunchAttempted = true
  return new Promise((resolve) => {
    launch(
      PLIX_TIZEN_LAN_PROXY_SERVICE_APP_ID,
      () => {
        resolve()
      },
      () => {
        resolve()
      },
    )
  })
}

/** Installs `window.plixLanProxyNative` backed by the Tizen native LAN proxy service. */
export function installPlixLanProxyNative(): void {
  const win = window as InstallWindow
  if (win.plixLanProxyNative) {
    return
  }
  win.plixLanProxyNative = {
    start: async (options: LanProxyStartOptions) => {
      await launchLanProxyServiceIfNeeded()
      await waitForTizenLanProxyControl()
      return startTizenLanProxyViaControl(options)
    },
  }
}