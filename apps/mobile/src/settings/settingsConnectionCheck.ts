import { formatHealthCheckLine } from '../api/serverHealth'
import type { PlixClient } from '../api/types'

export type ConnectionCheckSuccess = {
  ok: true
  serverName: string
  apiVersion: string
  latencyMs: number | null
  line: string
}

export type ConnectionCheckFailure = {
  ok: false
  line: string
}

export type ConnectionCheckResult = ConnectionCheckSuccess | ConnectionCheckFailure

function httpStatusFromMessage(message: string): number | null {
  const match = /failed: (\d+)/.exec(message)
  if (match === null) {
    return null
  }
  const code = Number(match[1])
  return Number.isFinite(code) ? code : null
}

export async function runConnectionCheck(
  client: PlixClient,
): Promise<ConnectionCheckResult> {
  const health = await client.probeServerHealth()
  const healthLine = formatHealthCheckLine(health)
  if (!health.online) {
    return {
      ok: false,
      line: `${healthLine} · GET /api/server · skipped`,
    }
  }
  try {
    const serverInfo = await client.getServerInfo()
    return {
      ok: true,
      serverName: serverInfo.name,
      apiVersion: serverInfo.apiVersion,
      latencyMs: health.latencyMs,
      line: `${healthLine} · GET /api/server · ok`,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const code = httpStatusFromMessage(message)
    const serverLine =
      code !== null ? `GET /api/server · error · ${code}` : 'GET /api/server · error'
    return {
      ok: false,
      line: `${healthLine} · ${serverLine}`,
    }
  }
}