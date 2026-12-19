import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  TIZEN_MANDATORY_REGISTER_KEY_NAMES,
  TIZEN_REGISTER_KEY_NAMES,
  bootstrapTizenPlatform,
  createTizenPlatform,
  registerTizenKeys,
  resetTizenKeyRegistrationForTests,
} from './platform-tizen'

type TvInputDevice = {
  registerKeyBatch?: ReturnType<typeof vi.fn>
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
  resetTizenKeyRegistrationForTests()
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
    expect(registerKeyBatch).toHaveBeenCalledWith([...TIZEN_REGISTER_KEY_NAMES])
    expect(registerKey).not.toHaveBeenCalled()
    for (const name of TIZEN_MANDATORY_REGISTER_KEY_NAMES) {
      expect(TIZEN_REGISTER_KEY_NAMES).not.toContain(name)
    }
    expect(
      (window as Window & { __PLIX_PLATFORM__?: unknown }).__PLIX_PLATFORM__,
    ).toBeDefined()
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

  test('falls back to per-key registration when registerKeyBatch throws', () => {
    const registerKeyBatch = vi.fn(() => {
      throw new Error('batch unsupported')
    })
    const registerKey = vi.fn()
    mockTizen({ registerKeyBatch, registerKey })

    registerTizenKeys()

    expect(registerKeyBatch).toHaveBeenCalledTimes(1)
    expect(registerKey).toHaveBeenCalledTimes(TIZEN_REGISTER_KEY_NAMES.length)
  })

  test('registerTizenKeys is idempotent', () => {
    const registerKeyBatch = vi.fn()
    mockTizen({ registerKeyBatch, registerKey: vi.fn() })

    registerTizenKeys()
    registerTizenKeys()

    expect(registerKeyBatch).toHaveBeenCalledTimes(1)
  })
})