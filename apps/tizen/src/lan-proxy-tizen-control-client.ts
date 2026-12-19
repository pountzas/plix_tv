import type { LanProxyStartOptions } from '../../web-tv/src/platform/lanProxyEnsure'

/** Control plane for the Tizen native pinned LAN proxy service (see native/lan-pinned-proxy). */
export const PLIX_TIZEN_LAN_PROXY_CONTROL_BASE = 'http://127.0.0.1:37654'

export async function startTizenLanProxyViaControl(
  options: LanProxyStartOptions,
): Promise<{ proxyBaseUrl: string }> {
  const response = await fetch(`${PLIX_TIZEN_LAN_PROXY_CONTROL_BASE}/v1/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      upstreamBaseUrl: options.upstreamBaseUrl,
      certSha256: options.certSha256,
    }),
  })
  if (!response.ok) {
    const text = await response.text()
    throw new Error(text || `LAN proxy control failed (${response.status})`)
  }
  const payload = (await response.json()) as { proxyBaseUrl?: string }
  const proxyBaseUrl = payload.proxyBaseUrl?.trim()
  if (!proxyBaseUrl) {
    throw new Error('LAN proxy control returned no proxyBaseUrl')
  }
  return { proxyBaseUrl }
}

export async function stopTizenLanProxyViaControl(): Promise<void> {
  await fetch(`${PLIX_TIZEN_LAN_PROXY_CONTROL_BASE}/v1/stop`, { method: 'POST' })
}

export async function waitForTizenLanProxyControl(
  attempts = 12,
  delayMs = 250,
): Promise<void> {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const response = await fetch(`${PLIX_TIZEN_LAN_PROXY_CONTROL_BASE}/v1/health`)
      if (response.ok) {
        return
      }
    } catch {
      // Service may still be starting.
    }
    await new Promise((resolve) => {
      setTimeout(resolve, delayMs)
    })
  }
  throw new Error('Tizen LAN proxy control service not reachable')
}