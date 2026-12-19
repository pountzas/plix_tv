import { afterEach, describe, expect, test, vi } from 'vitest'
import { subscribeDeviceEvents, type EventSourceConstructor } from './subscribe'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

type FakeSourceInstance = {
  onmessage: ((event: { data: string }) => void) | null
  onerror: ((event: unknown) => void) | null
  close: ReturnType<typeof vi.fn>
}

describe('subscribeDeviceEvents', () => {
  test('uses EventSource when constructor works', () => {
    const received: string[] = []
    const instances: FakeSourceInstance[] = []
    class FakeSource implements FakeSourceInstance {
      onmessage: ((event: { data: string }) => void) | null = null
      onerror: ((event: unknown) => void) | null = null
      close = vi.fn()
      constructor() {
        instances.push(this)
      }
    }
    const Ctor = FakeSource as unknown as EventSourceConstructor
    const sub = subscribeDeviceEvents({
      eventSourceUrl: 'http://example/events',
      pollUrl: 'http://example/poll',
      eventSourceCtor: Ctor,
      onEvent: (event) => {
        received.push(event.type)
      },
    })
    instances[0]?.onmessage?.({ data: '{"type":"Pause"}' })
    sub.stop()
    expect(received).toEqual(['Pause'])
  })

  test('uses globalThis.EventSource when ctor is omitted', () => {
    const received: string[] = []
    const instances: FakeSourceInstance[] = []
    class GlobalSource implements FakeSourceInstance {
      onmessage: ((event: { data: string }) => void) | null = null
      onerror: ((event: unknown) => void) | null = null
      close = vi.fn()
      constructor() {
        instances.push(this)
      }
    }
    vi.stubGlobal('EventSource', GlobalSource)
    const sub = subscribeDeviceEvents({
      eventSourceUrl: 'http://example/events',
      pollUrl: 'http://example/poll',
      onEvent: (event) => {
        received.push(event.type)
      },
    })
    expect(instances).toHaveLength(1)
    instances[0]?.onmessage?.({ data: '{"type":"Resume"}' })
    sub.stop()
    expect(received).toEqual(['Resume'])
  })

  test('falls back to polling when eventSourceCtor is null', async () => {
    vi.useFakeTimers()
    const received: string[] = []
    const fetchImpl: typeof fetch = async () =>
      new Response(JSON.stringify([{ type: 'Play' }]), { status: 200 })
    const sub = subscribeDeviceEvents({
      eventSourceUrl: 'http://example/events',
      pollUrl: 'http://example/poll',
      eventSourceCtor: null,
      fetchImpl,
      pollIntervalMs: 1000,
      onEvent: (event) => {
        received.push(event.type)
      },
    })
    await vi.advanceTimersByTimeAsync(0)
    sub.stop()
    expect(received.length).toBeGreaterThanOrEqual(1)
    expect(received[0]).toBe('Play')
  })

  test('polls after repeated EventSource errors', async () => {
    vi.useFakeTimers()
    const received: string[] = []
    const instances: FakeSourceInstance[] = []
    class FlakySource implements FakeSourceInstance {
      onmessage: ((event: { data: string }) => void) | null = null
      onerror: ((event: unknown) => void) | null = null
      close = vi.fn()
      constructor() {
        instances.push(this)
      }
    }
    const fetchImpl: typeof fetch = async () =>
      new Response(JSON.stringify([{ type: 'Stop' }]), { status: 200 })
    const sub = subscribeDeviceEvents({
      eventSourceUrl: 'http://example/events',
      pollUrl: 'http://example/poll',
      eventSourceCtor: FlakySource,
      fetchImpl,
      pollIntervalMs: 500,
      onEvent: (event) => {
        received.push(event.type)
      },
    })
    expect(instances).toHaveLength(1)
    instances[0].onerror?.(new Event('error'))
    instances[0].onerror?.(new Event('error'))
    await vi.runOnlyPendingTimersAsync()
    sub.stop()
    expect(received).toContain('Stop')
  })

  test('ignores poll results after stop() even when fetch was in flight', async () => {
    vi.useFakeTimers()
    const received: string[] = []
    let resolveFetch: (value: Response) => void = () => {}
    const fetchImpl: typeof fetch = () =>
      new Promise((resolve) => {
        resolveFetch = resolve
      })
    const sub = subscribeDeviceEvents({
      eventSourceUrl: 'http://example/events',
      pollUrl: 'http://example/poll',
      eventSourceCtor: null,
      fetchImpl,
      pollIntervalMs: 10_000,
      onEvent: (event) => {
        received.push(event.type)
      },
    })
    await vi.advanceTimersByTimeAsync(0)
    sub.stop()
    resolveFetch(
      new Response(JSON.stringify([{ type: 'Play' }]), { status: 200 }),
    )
    await vi.runOnlyPendingTimersAsync()
    expect(received).toEqual([])
  })

  test('resets error streak after a valid EventSource message', async () => {
    vi.useFakeTimers()
    const instances: FakeSourceInstance[] = []
    class FlakySource implements FakeSourceInstance {
      onmessage: ((event: { data: string }) => void) | null = null
      onerror: ((event: unknown) => void) | null = null
      close = vi.fn()
      constructor() {
        instances.push(this)
      }
    }
    let pollCount = 0
    const fetchImpl: typeof fetch = async () => {
      pollCount += 1
      return new Response(JSON.stringify([{ type: 'Stop' }]), { status: 200 })
    }
    const sub = subscribeDeviceEvents({
      eventSourceUrl: 'http://example/events',
      pollUrl: 'http://example/poll',
      eventSourceCtor: FlakySource,
      fetchImpl,
      pollIntervalMs: 500,
      onEvent: () => {},
    })
    const source = instances[0]
    source.onerror?.(new Event('error'))
    source.onmessage?.({ data: '{"type":"Pause"}' })
    source.onerror?.(new Event('error'))
    await vi.advanceTimersByTimeAsync(2000)
    sub.stop()
    expect(pollCount).toBe(0)
  })

  test('skips malformed SSE payloads', () => {
    const received: string[] = []
    const instances: FakeSourceInstance[] = []
    class FakeSource implements FakeSourceInstance {
      onmessage: ((event: { data: string }) => void) | null = null
      onerror: ((event: unknown) => void) | null = null
      close = vi.fn()
      constructor() {
        instances.push(this)
      }
    }
    const Ctor = FakeSource as EventSourceConstructor
    const sub = subscribeDeviceEvents({
      eventSourceUrl: 'http://example/events',
      pollUrl: 'http://example/poll',
      eventSourceCtor: Ctor,
      onEvent: (event) => {
        received.push(event.type)
      },
    })
    instances[0]?.onmessage?.({ data: '{"type":"NotACommand"}' })
    instances[0]?.onmessage?.({ data: '{"type":"Pause"}' })
    sub.stop()
    expect(received).toEqual(['Pause'])
  })
})