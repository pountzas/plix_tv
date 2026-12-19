import type { LanProxyHost, LanProxyStartOptions } from '../../web-tv/src/platform/lanProxyEnsure'

export type TizenLanProxyNative = {
  start: (
    options: LanProxyStartOptions,
  ) => { proxyBaseUrl: string } | Promise<{ proxyBaseUrl: string }>
}

type TizenBridgeWindow = Window & {
  plixLanProxyNative?: TizenLanProxyNative
}

/** Native (or injected) loopback proxy; WebKit cannot pin LAN TLS itself. */
export function createTizenLanProxyHost(): LanProxyHost {
  return {
    ensureProxy: async (options: LanProxyStartOptions) => {
      const native = (window as TizenBridgeWindow).plixLanProxyNative
      if (!native || typeof native.start !== 'function') {
        throw new Error('Tizen pinned LAN proxy native bridge unavailable')
      }
      const result = await Promise.resolve(native.start(options))
      const proxyBaseUrl = result.proxyBaseUrl.trim()
      if (!proxyBaseUrl) {
        throw new Error('Tizen LAN proxy returned no proxyBaseUrl')
      }
      return { proxyBaseUrl }
    },
  }
}