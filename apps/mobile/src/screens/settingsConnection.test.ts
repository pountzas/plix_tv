import { expect, test, vi } from 'vitest'
import { checkServerConnection } from './settingsConnection'

test('checkServerConnection reports ok when health and server info succeed', async () => {
  const client = {
    probeServerHealth: vi.fn(async () => ({ online: true, latencyMs: 12 })),
    getServerInfo: vi.fn(async () => ({
      name: 'NIKOS-PC',
      version: '0.1.0',
      apiVersion: '0.3.0-slice3',
    })),
  }
  const result = await checkServerConnection(client)
  expect(result.ok).toBe(true)
  if (result.ok) {
    expect(result.serverName).toBe('NIKOS-PC')
    expect(result.healthLine).toContain('/health')
    expect(result.healthLine).toContain('ok')
    expect(result.health).toEqual({ online: true, latencyMs: 12 })
  }
  expect(client.probeServerHealth).toHaveBeenCalled()
  expect(client.getServerInfo).toHaveBeenCalled()
})

test('checkServerConnection reports error when health is offline', async () => {
  const client = {
    probeServerHealth: vi.fn(async () => ({ online: false, latencyMs: null })),
    getServerInfo: vi.fn(async () => ({
      name: 'NIKOS-PC',
      version: '0.1.0',
      apiVersion: '0.3.0-slice3',
    })),
  }
  const result = await checkServerConnection(client)
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.message).toMatch(/health|offline|connection/i)
    expect(result.health).toEqual({ online: false, latencyMs: null })
  }
})

test('checkServerConnection returns offline health when probe throws', async () => {
  const client = {
    probeServerHealth: vi.fn(async () => {
      throw new Error('timeout')
    }),
    getServerInfo: vi.fn(),
  }
  const result = await checkServerConnection(client)
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.health).toEqual({ online: false, latencyMs: null })
  }
})

test('checkServerConnection reports error when getServerInfo throws', async () => {
  const client = {
    probeServerHealth: vi.fn(async () => ({ online: true, latencyMs: 5 })),
    getServerInfo: vi.fn(async () => {
      throw new Error('getServerInfo failed: 503')
    }),
  }
  const result = await checkServerConnection(client)
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.health).toEqual({ online: true, latencyMs: 5 })
  }
})