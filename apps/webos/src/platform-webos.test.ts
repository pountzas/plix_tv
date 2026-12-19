// @vitest-environment jsdom

import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  createWebosPlatform,
  handleWebosKeyDown,
  readWebosDeviceName,
  resetWebosPlatformStateForTests,
} from './platform-webos'

describe('platform-webos', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    resetWebosPlatformStateForTests()
    delete (window as Window & { webOS?: unknown }).webOS
  })

  test('readWebosDeviceName returns null without device APIs', () => {
    expect(readWebosDeviceName()).toBeNull()
  })

  test('readWebosDeviceName reads webOS.deviceInfo when present', () => {
    ;(window as Window & { webOS?: { deviceInfo?: { modelName: string } } }).webOS =
      { deviceInfo: { modelName: 'LG OLED' } }
    expect(readWebosDeviceName()).toBe('LG OLED')
  })

  test('readWebosDeviceName reads webOS.deviceInfo callback when present', () => {
    ;(window as Window & {
      webOS?: {
        deviceInfo?: (cb: (info: { modelName: string }) => void) => void
      }
    }).webOS = {
      deviceInfo: (cb) => {
        cb({ modelName: 'LG C1' })
      },
    }
    expect(readWebosDeviceName()).toBe('LG C1')
  })

  test('registerPlatformKeys removes prior listener before re-registering', () => {
    const platform = createWebosPlatform()
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    const addSpy = vi.spyOn(window, 'addEventListener')
    platform.registerPlatformKeys()
    platform.registerPlatformKeys()
    expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function))
    expect(addSpy.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(
      2,
    )
  })

  test('createWebosPlatform passes through secureFetch without LAN proxy config', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok'))
    vi.stubGlobal('fetch', fetchMock)
    const platform = createWebosPlatform()

    await platform.secureFetch({ url: 'https://example.test', method: 'GET' })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.test',
      expect.objectContaining({ method: 'GET' }),
    )

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    platform.openMedia('https://stream.test/play.m3u8')
    await vi.waitFor(() => {
      expect(openSpy).toHaveBeenCalledWith('https://stream.test/play.m3u8')
    })
  })

  test('rewrites paired LAN HTTPS through loopback proxy base', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok'))
    vi.stubGlobal('fetch', fetchMock)
    const request = vi.fn((_uri: string, options: { onSuccess?: (r: unknown) => void }) => {
      options.onSuccess?.({ proxyBaseUrl: 'http://127.0.0.1:41234' })
      return { cancel: vi.fn() }
    })
    ;(window as Window & {
      webOS?: { service?: { request: typeof request } }
    }).webOS = { service: { request } }
    const platform = createWebosPlatform()
    platform.storage.setItem(
      'plix.pairing.baseUrl',
      'https://192.168.1.5:32400',
    )
    platform.storage.setItem('plix.pairing.certSha256', 'a'.repeat(64))

    await platform.secureFetch({
      url: 'https://192.168.1.5:32400/api/libraries',
    })

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:41234/api/libraries',
      expect.any(Object),
    )
  })

  test('Back keycode 461 closes app on root screen', () => {
    const closeApp = vi.fn()
    const handled = handleWebosKeyDown(
      { keyCode: 461, preventDefault: vi.fn() } as unknown as KeyboardEvent,
      { onRootScreen: () => true, closeApp },
    )

    expect(handled).toBe(true)
    expect(closeApp).toHaveBeenCalledOnce()
  })

  test('maps play media key 415 without closing', () => {
    const closeApp = vi.fn()
    const handled = handleWebosKeyDown(
      { keyCode: 415, preventDefault: vi.fn() } as unknown as KeyboardEvent,
      { onRootScreen: () => true, closeApp },
    )

    expect(handled).toBe(true)
    expect(closeApp).not.toHaveBeenCalled()
  })
})