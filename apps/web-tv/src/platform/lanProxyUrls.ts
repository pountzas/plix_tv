export function stripTrailingSlash(url: string): string {
  return url.endsWith('/') ? url.slice(0, -1) : url
}

export function isLanHttpsTarget(targetUrl: string, pairingBaseUrl: string): boolean {
  try {
    const target = new URL(targetUrl)
    const base = new URL(stripTrailingSlash(pairingBaseUrl))
    return target.protocol === 'https:' && target.origin === base.origin
  } catch {
    return false
  }
}

export function rewriteUrlForLanProxy(
  proxyBaseUrl: string,
  upstreamAbsoluteUrl: string,
): string {
  const proxy = new URL(stripTrailingSlash(proxyBaseUrl))
  const upstream = new URL(upstreamAbsoluteUrl)
  return `${proxy.origin}${upstream.pathname}${upstream.search}`
}