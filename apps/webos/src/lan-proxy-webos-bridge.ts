import type { LanProxyHost, LanProxyStartOptions } from '../../web-tv/src/platform/lanProxyEnsure'

type WebosServiceRequest = (
  uri: string,
  options: {
    method: string
    parameters?: Record<string, string>
    onSuccess?: (response: { proxyBaseUrl?: string }) => void
    onFailure?: (error: { errorText?: string }) => void
  },
) => { cancel: () => void }

type WebosBridgeWindow = Window & {
  webOS?: {
    service?: {
      request: WebosServiceRequest
    }
  }
}

const SERVICE_URI = 'luna://tv.plix.app.pinnedlanproxy'

export function createWebosLanProxyHost(): LanProxyHost {
  return {
    ensureProxy: (options: LanProxyStartOptions) =>
      new Promise((resolve, reject) => {
        const request = (window as WebosBridgeWindow).webOS?.service?.request
        if (!request) {
          reject(new Error('webOS pinned LAN proxy service unavailable'))
          return
        }
        request(`${SERVICE_URI}/start`, {
          method: 'start',
          parameters: {
            upstreamBaseUrl: options.upstreamBaseUrl,
            certSha256: options.certSha256,
          },
          onSuccess: (response) => {
            const proxyBaseUrl = response.proxyBaseUrl?.trim()
            if (!proxyBaseUrl) {
              reject(new Error('LAN proxy service returned no proxyBaseUrl'))
              return
            }
            resolve({ proxyBaseUrl })
          },
          onFailure: (error) => {
            reject(
              new Error(
                error.errorText ?? 'LAN proxy service start failed',
              ),
            )
          },
        })
      }),
  }
}