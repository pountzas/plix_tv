// @vitest-environment jsdom

import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  createWebosPlatform,
  handleWebosKeyDown,
  readWebosDeviceName,
} from './platform-webos'

describe('platform-webos', () => {
  afterEach(() => {
    vi.restoreAllMocks()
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

  test('createWebosPlatform passes through secureFetch and openMedia', async () => {
    const platform = createWebosPlatform()
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok'))
    vi.stubGlobal('fetch', fetchMock)

    await platform.secureFetch({ url: 'https://example.test', method: 'GET' })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.test',
      expect.objectContaining({ method: 'GET' }),
    )

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    platform.openMedia('https://stream.test/play.m3u8')
    expect(openSpy).toHaveBeenCalledWith('https://stream.test/play.m3u8')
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