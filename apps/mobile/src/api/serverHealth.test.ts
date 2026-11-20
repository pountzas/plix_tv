import { afterEach, expect, test, vi } from 'vitest'
import { formatHealthCheckLine, probeHealth } from './serverHealth'

test('probeHealth returns online and latency when GET /health succeeds', async () => {
  let t = 0
  const now = () => {
    t += 1
    return t
  }
  const fetchImpl: typeof fetch = async () =>
    new Response(JSON.stringify({ status: 'ok' }), { status: 200 })
  const result = await probeHealth(fetchImpl, 'http://192.168.1.5:32400', now)
  expect(result).toEqual({ online: true, latencyMs: 1 })
})

test('probeHealth returns offline when GET /health fails', async () => {
  const fetchImpl: typeof fetch = async () => new Response(null, { status: 503 })
  const result = await probeHealth(fetchImpl, 'http://192.168.1.5:32400')
  expect(result).toEqual({ online: false, latencyMs: null })
})

test('probeHealth returns offline when fetch throws', async () => {
  const fetchImpl: typeof fetch = async () => {
    throw new Error('network down')
  }
  const result = await probeHealth(fetchImpl, 'http://192.168.1.5:32400')
  expect(result).toEqual({ online: false, latencyMs: null })
})

test('formatHealthCheckLine shows ok and latency when online', () => {
  expect(formatHealthCheckLine({ online: true, latencyMs: 12 })).toBe(
    'GET /health · ok · 12 ms',
  )
})

test('formatHealthCheckLine shows offline when unreachable', () => {
  expect(formatHealthCheckLine({ online: false, latencyMs: null })).toBe(
    'GET /health · offline',
  )
})

test('probeHealth returns offline when fetch never resolves before timeout', async () => {
  const fetchImpl: typeof fetch = () => new Promise(() => {})
  const result = await probeHealth(fetchImpl, 'http://192.168.1.5:32400', undefined, 25)
  expect(result).toEqual({ online: false, latencyMs: null })
})

afterEach(() => {
  vi.useRealTimers()
})

test('probeHealth clears the race timeout after a fast successful probe', async () => {
  vi.useFakeTimers()
  const fetchImpl: typeof fetch = async () =>
    new Response(JSON.stringify({ status: 'ok' }), { status: 200 })
  await probeHealth(fetchImpl, 'http://192.168.1.5:32400')
  expect(vi.getTimerCount()).toBe(0)
})