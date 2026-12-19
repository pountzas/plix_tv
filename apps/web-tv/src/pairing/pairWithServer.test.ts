import { describe, expect, test, vi } from 'vitest'
import type { SecureFetchInit } from '../platform/types'
import { createMemoryPlatformStorage } from '../platform/tests/memoryStorage'
import { PLIX_STORAGE_KEYS } from '../platform/storageKeys'
import { PAIRING_PIN_REJECTED_MESSAGE } from './pairingErrors'
import { pairWithServer } from './pairWithServer'
import { clearReportedDeviceId } from './reportedDevice'
import { readStoredPairingSession } from './storedPairingSession'

const CERT = 'a'.repeat(64)

describe('pairWithServer', () => {
  test('stores session and reports capabilities on success', async () => {
    clearReportedDeviceId()
    const storage = createMemoryPlatformStorage()
    const putCapabilities = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    const secureFetch = vi.fn(async (init: SecureFetchInit) => {
      if (init.url.endsWith('/api/pairing/complete')) {
        return new Response(
          JSON.stringify({
            deviceId: 'dev-1',
            token: 'raw-bearer-once',
            certSha256: CERT,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      if (init.url.endsWith('/capabilities')) {
        return putCapabilities(init)
      }
      return new Response(null, { status: 404 })
    })

    await pairWithServer({
      baseUrl: 'https://192.168.1.5:32400',
      pin: '123456',
      deviceName: 'Living room TV',
      secureFetch,
      storage,
      capabilities: {
        video: ['h264'],
        audio: ['aac'],
        containers: ['mp4', 'mpegts'],
      },
    })

    const session = readStoredPairingSession(storage)
    expect(session?.deviceId).toBe('dev-1')
    expect(storage.getItem(PLIX_STORAGE_KEYS.pairingToken)).toBe('raw-bearer-once')
    expect(putCapabilities).toHaveBeenCalled()
    const completeInit = secureFetch.mock.calls[0]?.[0] as SecureFetchInit | undefined
    const completeBody = JSON.parse(
      typeof completeInit?.body === 'string' ? completeInit.body : '{}',
    ) as { deviceKind: string }
    expect(completeBody.deviceKind).toBe('tv')
  })

  test('surfaces 401 without storing token', async () => {
    const storage = createMemoryPlatformStorage()
    const secureFetch = vi.fn(async () => new Response(null, { status: 401 }))

    await expect(
      pairWithServer({
        baseUrl: 'https://192.168.1.5:32400',
        pin: '000000',
        deviceName: 'Living room TV',
        secureFetch,
        storage,
        capabilities: {
          video: ['h264'],
          audio: ['aac'],
          containers: ['mp4', 'mpegts'],
        },
      }),
    ).rejects.toThrow(PAIRING_PIN_REJECTED_MESSAGE)

    expect(readStoredPairingSession(storage)).toBeNull()
  })

  test('keeps session when capability report fails', async () => {
    clearReportedDeviceId()
    const storage = createMemoryPlatformStorage()
    const secureFetch = vi.fn(async (init: SecureFetchInit) => {
      if (init.url.endsWith('/api/pairing/complete')) {
        return new Response(
          JSON.stringify({
            deviceId: 'dev-2',
            token: 'tok',
            certSha256: CERT,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response(null, { status: 500 })
    })

    await pairWithServer({
      baseUrl: 'https://192.168.1.5:32400',
      pin: '123456',
      deviceName: 'TV',
      secureFetch,
      storage,
      capabilities: {
        video: ['h264'],
        audio: ['aac'],
        containers: ['mp4', 'mpegts'],
      },
    })

    expect(readStoredPairingSession(storage)?.deviceId).toBe('dev-2')
  })
})