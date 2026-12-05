import type { DeviceKindDto, ServerInfoDto } from '../api/types'
import { formatServerAddress } from '../lib/urls'

export function formatLocalAddress(baseUrl: string): string {
  return formatServerAddress(baseUrl)
}

export function formatHealthLine(healthy: boolean): string {
  return healthy ? 'GET /health · ok' : 'GET /health · unavailable'
}

export function serverSummaryLine(
  info: ServerInfoDto,
  healthy: boolean,
): string {
  const running = healthy ? 'Running' : 'Unavailable'
  return `${info.name} · v${info.version} · SQLite · ${running}`
}

export function deviceKindLabel(kind: DeviceKindDto): string {
  switch (kind) {
    case 'phone':
      return 'Phone'
    case 'tv':
      return 'TV'
    case 'desktop':
      return 'Desktop'
    default: {
      const _exhaustive: never = kind
      return _exhaustive
    }
  }
}

const LAST_SEEN_BUCKETS_SEC = [
  { max: 60, label: 'just now' },
  { max: 3_600, label: 'minutes' },
  { max: 86_400, label: 'hours' },
  { max: Number.POSITIVE_INFINITY, label: 'days' },
] as const

export function formatDeviceLastSeen(
  lastSeenAtMs: number | null | undefined,
  nowMs: number,
): string {
  if (lastSeenAtMs == null) {
    return 'last seen unknown'
  }
  const deltaSec = Math.max(0, Math.floor((nowMs - lastSeenAtMs) / 1000))
  if (deltaSec < LAST_SEEN_BUCKETS_SEC[0].max) {
    return 'last seen just now'
  }
  if (deltaSec < LAST_SEEN_BUCKETS_SEC[1].max) {
    const minutes = Math.max(1, Math.floor(deltaSec / 60))
    return `last seen ${minutes} min ago`
  }
  if (deltaSec < LAST_SEEN_BUCKETS_SEC[2].max) {
    const hours = Math.max(1, Math.floor(deltaSec / 3_600))
    return `last seen ${hours} h ago`
  }
  const days = Math.max(1, Math.floor(deltaSec / 86_400))
  return `last seen ${days} d ago`
}

export function formatPinExpiry(expiresAt: string, nowMs: number): string {
  const expiresMs = Date.parse(expiresAt)
  if (Number.isNaN(expiresMs)) {
    return 'Expiry unknown'
  }
  if (expiresMs <= nowMs) {
    return 'Expired'
  }
  const date = new Date(expiresMs)
  const hours = date.getUTCHours().toString().padStart(2, '0')
  const minutes = date.getUTCMinutes().toString().padStart(2, '0')
  return `Expires ${hours}:${minutes}`
}

export function splitPairingPin(pin: string): string[] {
  return pin.split('').slice(0, 6)
}