import { expect, test } from 'vitest'
import type { PlixClient } from '../api/types'
import { runConnectionCheck } from './settingsConnectionCheck'

function client(overrides?: Partial<PlixClient>): PlixClient {
  return {
    completePairing: async () => {
      throw new Error('unexpected')
    },
    listMovies: async () => [],
    listShows: async () => [],
    listShowEpisodes: async () => [],
    listTracks: async () => [],
    createPlaybackSession: async () => {
      throw new Error('unexpected')
    },
    listDevices: async () => [],
    getServerInfo: async () => ({
      name: 'NIKOS-PC',
      version: '0.1.0',
      apiVersion: '0.3.0-slice3',
    }),
    probeServerHealth: async () => ({ online: true, latencyMs: 42 }),
    sendPlaybackCommand: async () => undefined,
    deletePlaybackSession: async () => undefined,
    putProgress: async () => undefined,
    getProgress: async () => null,
    getSessionPosition: async () => null,
    deleteDevice: async () => undefined,
    ...overrides,
  }
}

test('runConnectionCheck succeeds when health and server info respond', async () => {
  const result = await runConnectionCheck(client())
  expect(result).toEqual({
    ok: true,
    serverName: 'NIKOS-PC',
    apiVersion: '0.3.0-slice3',
    latencyMs: 42,
    line: 'GET /health · ok · 42 ms · GET /api/server · ok',
  })
})

test('runConnectionCheck fails when health probe is offline', async () => {
  const result = await runConnectionCheck(
    client({
      probeServerHealth: async () => ({ online: false, latencyMs: null }),
    }),
  )
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.line).toContain('GET /health · offline')
  }
})

test('runConnectionCheck fails when server info request fails', async () => {
  const result = await runConnectionCheck(
    client({
      getServerInfo: async () => {
        throw new Error('getServerInfo failed: 503')
      },
    }),
  )
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.line).toContain('GET /api/server · error')
  }
})