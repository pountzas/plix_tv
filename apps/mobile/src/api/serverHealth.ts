import type { HealthProbeResult } from './types'

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

export async function probeHealth(
  fetchImpl: typeof fetch,
  baseUrl: string,
  now: () => number = () => Date.now(),
): Promise<HealthProbeResult> {
  const started = now()
  try {
    const response = await fetchImpl(joinUrl(baseUrl, '/health'))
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