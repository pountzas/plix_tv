export function joinStreamUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`
}

export function formatServerAddress(baseUrl: string): string {
  try {
    const url = new URL(baseUrl)
    if (url.port !== '') {
      return `${url.hostname}:${url.port}`
    }
    const fallbackPort = url.protocol === 'https:' ? '443' : '80'
    return `${url.hostname}:${fallbackPort}`
  } catch {
    return baseUrl
  }
}