import { formatHealthCheckLine } from '../api/serverHealth'
import type { HealthProbeResult } from '../api/types'

export type HealthBadgeStyle = 'checking' | 'online' | 'offline'

export function healthBadgeStyle(
  data: HealthProbeResult | undefined,
): HealthBadgeStyle {
  if (data === undefined) {
    return 'checking'
  }
  return data.online ? 'online' : 'offline'
}

export function healthBadgeLabel(data: HealthProbeResult | undefined): string {
  const style = healthBadgeStyle(data)
  switch (style) {
    case 'checking':
      return 'Checking…'
    case 'online':
      return 'Online'
    case 'offline':
      return 'Offline'
    default: {
      const _exhaustive: never = style
      return _exhaustive
    }
  }
}

export function healthCheckLineForUi(
  data: HealthProbeResult | undefined,
): string {
  if (data === undefined) {
    return 'GET /health · checking…'
  }
  return formatHealthCheckLine(data)
}