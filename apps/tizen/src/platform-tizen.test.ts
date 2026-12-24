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
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('createTizenPlatform', () => {
  test('passes through secureFetch when LAN proxy is not configured', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response('ok'))
    vi.stubGlobal('fetch', fetchSpy)
    const platform = createTizenPlatform()
    await platform.secureFetch({ url: 'https://example.test/ping' })
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://example.test/ping',
      expect.objectContaining({}),
    )
    platform.openMedia('https://example.test/v.mp4')
  })

  test('rewrites paired LAN HTTPS URLs through loopback proxy base', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response('ok'))
    vi.stubGlobal('fetch', fetchSpy)
    ;(window as Window & {
      plixLanProxyNative?: {
        start: ReturnType<typeof vi.fn>
      }
    }).plixLanProxyNative = {
      start: vi.fn().mockResolvedValue({ proxyBaseUrl: 'http://127.0.0.1:41234' }),
    }
    const platform = createTizenPlatform()
    platform.storage.setItem(
      'plix.pairing.baseUrl',
      'https://192.168.1.5:32400',
    )
    platform.storage.setItem('plix.pairing.certSha256', 'a'.repeat(64))
    await platform.secureFetch({
      url: 'https://192.168.1.5:32400/api/movies',
    })
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://127.0.0.1:41234/api/movies',
      expect.any(Object),
    )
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