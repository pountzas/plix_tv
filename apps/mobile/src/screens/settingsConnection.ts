import { formatHealthCheckLine } from '../api/serverHealth'
import type { HealthProbeResult, ServerInfoDto } from '../api/types'

type ConnectionCheckResult =
  | {
      ok: true
      health: HealthProbeResult
      healthLine: string
      serverName: string
      serverInfo: ServerInfoDto
    }
  | {
      ok: false
      health: HealthProbeResult
      message: string
      healthLine?: string
    }

type ConnectionClient = {
  probeServerHealth: () => Promise<HealthProbeResult>
  getServerInfo: () => Promise<ServerInfoDto>
}

export async function checkServerConnection(
  client: ConnectionClient,
): Promise<ConnectionCheckResult> {
  let health: HealthProbeResult
  const offlineHealth: HealthProbeResult = { online: false, latencyMs: null }

  try {
    health = await client.probeServerHealth()
  } catch {
    return {
      ok: false,
      health: offlineHealth,
      message: 'Could not reach the server (health check failed).',
    }
  }

  const healthLine = formatHealthCheckLine(health)
  if (!health.online) {
    return {
      ok: false,
      health,
      message: 'Server health check failed.',
      healthLine,
    }
  }

  try {
    const serverInfo = await client.getServerInfo()
    return {
      ok: true,
      health,
      healthLine,
      serverName: serverInfo.name,
      serverInfo,
    }
  } catch {
    return {
      ok: false,
      health,
      message: 'Server responded to /health but GET /api/server failed.',
      healthLine,
    }
  }
}