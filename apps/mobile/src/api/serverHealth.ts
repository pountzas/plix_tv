import type { HealthProbeResult } from './types'

export const HEALTH_PROBE_TIMEOUT_MS = 3000

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

function healthProbeTimeout(timeoutMs: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error('health probe timeout')), timeoutMs)
  })
}

export async function probeHealth(
  fetchImpl: typeof fetch,
  baseUrl: string,
  now: () => number = () => Date.now(),
  timeoutMs: number = HEALTH_PROBE_TIMEOUT_MS,
): Promise<HealthProbeResult> {
  const started = now()
  try {
    const response = await Promise.race([
      fetchImpl(joinUrl(baseUrl, '/health')),
      healthProbeTimeout(timeoutMs),
    ])
    if (!response.ok) {
      return { online: false, latencyMs: null }
    }
    const latencyMs = now() - started
    return { online: true, latencyMs }
  } catch {
    return { online: false, latencyMs: null }
  }
}

export function formatHealthCheckLine(result: HealthProbeResult): string {
  if (!result.online || result.latencyMs === null) {
    return 'GET /health · offline'
  }
  return `GET /health · ok · ${result.latencyMs} ms`
}