import { afterEach, describe, expect, test, vi } from 'vitest'
import { subscribeDeviceEvents, type EventSourceConstructor } from './subscribe'

afterEach(() => {
  vi.useRealTimers()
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

  test('falls back to polling when EventSource ctor is missing', async () => {
    vi.useFakeTimers()
    const received: string[] = []
    const fetchImpl: typeof fetch = async () =>
      new Response(JSON.stringify([{ type: 'Play' }]), { status: 200 })
    const sub = subscribeDeviceEvents({
      eventSourceUrl: 'http://example/events',
      pollUrl: 'http://example/poll',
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
})