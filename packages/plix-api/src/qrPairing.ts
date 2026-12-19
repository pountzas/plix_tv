const QR_VERSION = 1 as const

export type TvSetupQrPayload = {
  v: typeof QR_VERSION
  kind: 'tv-setup'
  listenUrl: string
  secret: string
  deviceName: string
}

export type ServerPinQrPayload = {
  v: typeof QR_VERSION
  kind: 'server-pin'
  baseUrl: string
  pin: string
}

export type QrPairingPayload = TvSetupQrPayload | ServerPinQrPayload

export type TvPairPushBody = {
  secret: string
  baseUrl: string
  pin: string
  certSha256?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseVersion(value: unknown): typeof QR_VERSION | null {
  return value === QR_VERSION ? QR_VERSION : null
}

function parseHttpishUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null
    }
    if (url.username || url.password) {
      return null
    }
    return trimmed.replace(/\/$/, '')
  } catch {
    return null
  }
}

function parseHttpsBaseUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'https:') {
      return null
    }
    return trimmed.replace(/\/$/, '')
  } catch {
    return null
  }
}

export function buildTvSetupQrPayload(input: {
  listenUrl: string
  secret: string
  deviceName: string
}): TvSetupQrPayload {
  return {
    v: QR_VERSION,
    kind: 'tv-setup',
    listenUrl: input.listenUrl.trim(),
    secret: input.secret.trim(),
    deviceName: input.deviceName.trim(),
  }
}

export function buildServerPinQrPayload(input: {
  baseUrl: string
  pin: string
}): ServerPinQrPayload {
  return {
    v: QR_VERSION,
    kind: 'server-pin',
    baseUrl: input.baseUrl.trim().replace(/\/$/, ''),
    pin: input.pin.trim(),
  }
}

export function encodeQrPairingPayload(payload: QrPairingPayload): string {
  return JSON.stringify(payload)
}

export function parseTvSetupQrPayload(raw: unknown): TvSetupQrPayload | null {
  if (!isRecord(raw)) {
    return null
  }
  if (parseVersion(raw.v) !== QR_VERSION) {
    return null
  }
  if (raw.kind !== 'tv-setup') {
    return null
  }
  const listenUrl = parseHttpishUrl(raw.listenUrl)
  const secret = typeof raw.secret === 'string' ? raw.secret.trim() : ''
  const deviceName =
    typeof raw.deviceName === 'string' ? raw.deviceName.trim() : ''
  if (!listenUrl || secret.length < 8 || deviceName.length === 0) {
    return null
  }
  return {
    v: QR_VERSION,
    kind: 'tv-setup',
    listenUrl,
    secret,
    deviceName,
  }
}

export function parseServerPinQrPayload(raw: unknown): ServerPinQrPayload | null {
  if (!isRecord(raw)) {
    return null
  }
  if (parseVersion(raw.v) !== QR_VERSION) {
    return null
  }
  if (raw.kind !== 'server-pin') {
    return null
  }
  const baseUrl = parseHttpsBaseUrl(raw.baseUrl)
  const pin = typeof raw.pin === 'string' ? raw.pin.trim() : ''
  if (!baseUrl || !/^\d{6}$/.test(pin)) {
    return null
  }
  return {
    v: QR_VERSION,
    kind: 'server-pin',
    baseUrl,
    pin,
  }
}

export function parseQrPairingJson(text: string): QrPairingPayload | null {
  try {
    const raw: unknown = JSON.parse(text)
    return parseTvSetupQrPayload(raw) ?? parseServerPinQrPayload(raw)
  } catch {
    return null
  }
}

const CERT_SHA256_RE = /^[0-9a-f]{64}$/

export function parseTvPairPushBody(
  raw: unknown,
  expectedSecret: string,
): TvPairPushBody | null {
  if (!isRecord(raw)) {
    return null
  }
  const secret = typeof raw.secret === 'string' ? raw.secret.trim() : ''
  if (secret.length === 0 || secret !== expectedSecret) {
    return null
  }
  const baseUrl = parseHttpsBaseUrl(raw.baseUrl)
  const pin = typeof raw.pin === 'string' ? raw.pin.trim() : ''
  if (!baseUrl || !/^\d{6}$/.test(pin)) {
    return null
  }
  let certSha256: string | undefined
  if (raw.certSha256 !== undefined) {
    const rawPin = typeof raw.certSha256 === 'string' ? raw.certSha256.trim().toLowerCase() : ''
    if (!CERT_SHA256_RE.test(rawPin)) {
      return null
    }
    certSha256 = rawPin
  }
  return { secret, baseUrl, pin, certSha256 }
}