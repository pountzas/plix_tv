import { afterEach, describe, expect, test, vi } from 'vitest'
import { TIZEN_MANDATORY_KEY_CODES } from '../../web-tv/src/keys/remoteKeys'
import {
  TIZEN_REGISTER_KEY_NAMES,
  bootstrapTizenPlatform,
  createTizenPlatform,
} from './platform-tizen'

type TvInputDevice = {
  registerKeyBatch: ReturnType<typeof vi.fn>
  registerKey: ReturnType<typeof vi.fn>
}

function mockTizen(tvinputdevice: TvInputDevice): void {
  Object.defineProperty(globalThis, 'tizen', {
    configurable: true,
    value: {
      tvinputdevice,
      application: {
        getCurrentApplication: () => ({ exit: vi.fn() }),
      },
      systeminfo: undefined,
    },
  })
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'tizen')
  Reflect.deleteProperty(globalThis, '__PLIX_PLATFORM__')
})

describe('createTizenPlatform', () => {
  test('passes through secureFetch and openMedia', async () => {
    const platform = createTizenPlatform()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('ok'),
    )
    await platform.secureFetch({ url: 'https://example.test/ping' })
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://example.test/ping',
      expect.objectContaining({}),
    )
    platform.openMedia('https://example.test/v.mp4')
  })
})

describe('bootstrapTizenPlatform', () => {
  test('uses registerKeyBatch with media and digit keys only', () => {
    const registerKeyBatch = vi.fn()
    const registerKey = vi.fn()
    mockTizen({ registerKeyBatch, registerKey })

    bootstrapTizenPlatform()

    expect(registerKeyBatch).toHaveBeenCalledTimes(1)
    expect(registerKeyBatch).toHaveBeenCalledWith(TIZEN_REGISTER_KEY_NAMES)
    expect(registerKey).not.toHaveBeenCalled()
    for (const name of ['ArrowLeft', 'ArrowRight', 'Enter', 'Back']) {
      expect(TIZEN_REGISTER_KEY_NAMES).not.toContain(name)
    }
    for (const code of TIZEN_MANDATORY_KEY_CODES) {
      expect(
        TIZEN_REGISTER_KEY_NAMES.some((name) => String(code) === name),
      ).toBe(false)
    }
    expect(window.__PLIX_PLATFORM__).toBeDefined()
  })

  test('falls back to registerKey when registerKeyBatch is missing', () => {
    const registerKey = vi.fn()
    Object.defineProperty(globalThis, 'tizen', {
      configurable: true,
      value: {
        tvinputdevice: { registerKey },
        application: {
          getCurrentApplication: () => ({ exit: vi.fn() }),
        },
      },
    })

    bootstrapTizenPlatform()

    expect(registerKey).toHaveBeenCalledTimes(TIZEN_REGISTER_KEY_NAMES.length)
    for (const name of TIZEN_REGISTER_KEY_NAMES) {
      expect(registerKey).toHaveBeenCalledWith(name)
    }
  })
})