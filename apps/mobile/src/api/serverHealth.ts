import type { HealthProbeResult } from './types'

export const HEALTH_PROBE_TIMEOUT_MS = 3000

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

export async function probeHealth(
  fetchImpl: typeof fetch,
  baseUrl: string,
  now: () => number = () => Date.now(),
  timeoutMs: number = HEALTH_PROBE_TIMEOUT_MS,
): Promise<HealthProbeResult> {
  const started = now()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => { reject(new Error('health probe timeout')); }, timeoutMs)
    })
    const response = await Promise.race([
      fetchImpl(joinUrl(baseUrl, '/health')),
      timeout,
    ])
    if (!response.ok) {
      return { online: false, latencyMs: null }
    }
    const latencyMs = now() - started
    return { online: true, latencyMs }
  } catch {
    return { online: false, latencyMs: null }
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer)
    }
  }
}

export function formatHealthCheckLine(result: HealthProbeResult): string {
  if (!result.online || result.latencyMs === null) {
    return 'GET /health · offline'
  }
  return `GET /health · ok · ${result.latencyMs} ms`
}