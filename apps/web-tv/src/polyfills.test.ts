import { afterEach, describe, expect, test, vi } from 'vitest'
import { installRuntimePolyfills } from './polyfills'

describe('installRuntimePolyfills', () => {
  const originalAbort = globalThis.AbortController
  const originalSignal = globalThis.AbortSignal

  afterEach(() => {
    globalThis.AbortController = originalAbort
    globalThis.AbortSignal = originalSignal
  })

  test('AbortControllerPoly invokes onabort and addEventListener abort handlers', () => {
    // @ts-expect-error test removes native implementation
    delete globalThis.AbortController
    // @ts-expect-error test removes native implementation
    delete globalThis.AbortSignal
    installRuntimePolyfills()

    const controller = new AbortController()
    const onabortProp = vi.fn()
    const onabortListener = vi.fn()
    controller.signal.onabort = onabortProp
    controller.signal.addEventListener('abort', onabortListener)
    controller.abort()

    expect(controller.signal.aborted).toBe(true)
    expect(onabortProp).toHaveBeenCalledTimes(1)
    expect(onabortListener).toHaveBeenCalledTimes(1)
  })
})