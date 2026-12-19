import type { DeviceEvent } from '@plix/api'

export type EventSourceLike = {
  onmessage: ((event: { data: string }) => void) | null
  onerror: ((event: unknown) => void) | null
  close: () => void
}

export type EventSourceConstructor = new (url: string) => EventSourceLike

export type SubscribeDeviceEventsOptions = {
  eventSourceUrl: string
  pollUrl: string
  onEvent: (event: DeviceEvent) => void
  /** Omit to use `globalThis.EventSource`; pass `null` to force polling. */
  eventSourceCtor?: EventSourceConstructor | null
  pollIntervalMs?: number
  fetchImpl?: typeof fetch
}

export type DeviceEventsSubscription = {
  stop: () => void
}

const DEVICE_EVENT_TYPES = new Set([
  'Play',
  'Pause',
  'Resume',
  'Seek',
  'Stop',
])

function isDeviceEvent(value: unknown): value is DeviceEvent {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const record = value as { type?: unknown; positionMs?: unknown }
  if (typeof record.type !== 'string' || !DEVICE_EVENT_TYPES.has(record.type)) {
    return false
  }
  if (record.type === 'Seek') {
    return typeof record.positionMs === 'number'
  }
  return true
}

function parseEvent(data: string): DeviceEvent | null {
  try {
    const parsed: unknown = JSON.parse(data)
    return isDeviceEvent(parsed) ? parsed : null
  } catch {
    return null
  }
}

function resolveEventSourceCtor(
  explicit: EventSourceConstructor | null | undefined,
): EventSourceConstructor | null {
  if (explicit === null) {
    return null
  }
  if (explicit !== undefined) {
    return explicit
  }
  const globalCtor = globalThis.EventSource
  if (typeof globalCtor === 'function') {
    return globalCtor as unknown as EventSourceConstructor
  }
  return null
}

export function subscribeDeviceEvents(
  options: SubscribeDeviceEventsOptions,
): DeviceEventsSubscription {
  const pollEvery = options.pollIntervalMs ?? 2000
  const fetchFn = options.fetchImpl ?? fetch
  let stopped = false
  let stopGeneration = 0
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let pollInFlight = false
  let eventSource: EventSourceLike | null = null
  let failCount = 0

  function startPolling(): void {
    if (pollTimer !== null) {
      return
    }
    const tick = async () => {
      if (stopped || pollInFlight) {
        return
      }
      pollInFlight = true
      const generationAtStart = stopGeneration
      try {
        const response = await fetchFn(options.pollUrl)
        if (generationAtStart !== stopGeneration) {
          return
        }
        if (!response.ok) {
          failCount += 1
          return
        }
        failCount = 0
        const payload: unknown = await response.json()
        if (generationAtStart !== stopGeneration) {
          return
        }
        if (!Array.isArray(payload)) {
          return
        }
        for (const item of payload) {
          if (isDeviceEvent(item)) {
            options.onEvent(item)
          }
        }
      } catch {
        if (generationAtStart === stopGeneration) {
          failCount += 1
        }
      } finally {
        pollInFlight = false
      }
    }
    void tick()
    pollTimer = setInterval(() => {
      void tick()
    }, pollEvery)
  }

  function stop(): void {
    stopped = true
    stopGeneration += 1
    if (pollTimer !== null) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    eventSource?.close()
    eventSource = null
  }

  const Ctor = resolveEventSourceCtor(options.eventSourceCtor)
  if (Ctor === null) {
    startPolling()
    return { stop }
  }

  try {
    eventSource = new Ctor(options.eventSourceUrl)
  } catch {
    startPolling()
    return { stop }
  }

  eventSource.onmessage = (message) => {
    const parsed = parseEvent(message.data)
    if (parsed) {
      failCount = 0
      options.onEvent(parsed)
    }
  }
  eventSource.onerror = () => {
    failCount += 1
    if (failCount >= 2) {
      eventSource?.close()
      eventSource = null
      startPolling()
    }
  }

  return { stop }
}