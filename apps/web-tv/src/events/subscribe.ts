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
  eventSourceCtor?: EventSourceConstructor
  pollIntervalMs?: number
  fetchImpl?: typeof fetch
  now?: () => number
}

export type DeviceEventsSubscription = {
  stop: () => void
}

function parseEvent(data: string): DeviceEvent | null {
  try {
    return JSON.parse(data) as DeviceEvent
  } catch {
    return null
  }
}

export function subscribeDeviceEvents(
  options: SubscribeDeviceEventsOptions,
): DeviceEventsSubscription {
  const pollEvery = options.pollIntervalMs ?? 2000
  const fetchFn = options.fetchImpl ?? fetch
  let stopped = false
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let eventSource: EventSourceLike | null = null
  let failCount = 0

  function startPolling(): void {
    if (pollTimer !== null) {
      return
    }
    const tick = async () => {
      if (stopped) {
        return
      }
      try {
        const response = await fetchFn(options.pollUrl)
        if (!response.ok) {
          failCount += 1
          return
        }
        failCount = 0
        const events = (await response.json()) as DeviceEvent[]
        for (const event of events) {
          options.onEvent(event)
        }
      } catch {
        failCount += 1
      }
    }
    void tick()
    pollTimer = setInterval(() => {
      void tick()
    }, pollEvery)
  }

  function stop(): void {
    stopped = true
    if (pollTimer !== null) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    eventSource?.close()
    eventSource = null
  }

  const Ctor = options.eventSourceCtor
  if (Ctor === undefined) {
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