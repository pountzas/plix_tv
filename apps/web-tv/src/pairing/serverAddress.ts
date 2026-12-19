const PLIX_SERVER_DEFAULT_PORT = 32400

function isValidIpv4(host: string): boolean {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return false
  }
  return host.split('.').every((octet) => {
    const value = Number(octet)
    return value >= 0 && value <= 255
  })
}

function isValidHostname(host: string): boolean {
  if (host.length === 0 || host.length > 253) {
    return false
  }
  return /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)*$/.test(
    host,
  )
}

function isValidServerHost(host: string): boolean {
  return isValidIpv4(host) || isValidHostname(host)
}

function explicitHttpsPort(rawInput: string, hostname: string): string | null {
  const escapedHost = hostname.replace(/\./g, '\\.')
  const portPattern = new RegExp(`^https://${escapedHost}:(\\d{1,5})(?:/|$)`, 'i')
  const match = portPattern.exec(rawInput.trim())
  const port = match?.[1]
  if (port === undefined) {
    return null
  }
  const portNumber = Number(port)
  if (portNumber < 1 || portNumber > 65_535) {
    return null
  }
  return port
}

export function buildHttpsServerBaseUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim()
  if (trimmed.length === 0) {
    return null
  }

  let host = trimmed
  let port: string | null = null

  if (trimmed.includes('://')) {
    try {
      const parsed = new URL(trimmed)
      if (parsed.protocol !== 'https:') {
        return null
      }
      host = parsed.hostname
      if (parsed.port.length > 0) {
        port = parsed.port
      } else {
        const explicitPort = explicitHttpsPort(trimmed, host)
        if (explicitPort !== null) {
          port = explicitPort
        }
      }
    } catch {
      return null
    }
  } else {
    const lastColon = trimmed.lastIndexOf(':')
    if (lastColon > 0 && trimmed.indexOf(':') === lastColon) {
      const candidatePort = trimmed.slice(lastColon + 1)
      if (/^\d{1,5}$/.test(candidatePort)) {
        const portNumber = Number(candidatePort)
        if (portNumber >= 1 && portNumber <= 65_535) {
          port = candidatePort
          host = trimmed.slice(0, lastColon)
        }
      }
    }
  }

  if (!isValidServerHost(host)) {
    return null
  }

  const resolvedPort = port ?? String(PLIX_SERVER_DEFAULT_PORT)
  return `https://${host}:${resolvedPort}`
}

function hostFromServerUrl(url: string): string | null {
  const trimmed = url.trim()
  if (trimmed.length === 0) {
    return null
  }
  const withScheme = trimmed.includes('://') ? trimmed : `https://${trimmed}`
  try {
    const host = new URL(withScheme).hostname
    return host.length > 0 ? host : null
  } catch {
    return null
  }
}

export function serverCardLabel(url: string, discoveredName: string | null | undefined): string {
  const name = discoveredName?.trim() ?? ''
  if (name.length > 0) {
    return name
  }
  return hostFromServerUrl(url) ?? url
}