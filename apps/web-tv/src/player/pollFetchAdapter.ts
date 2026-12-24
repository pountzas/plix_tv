/** Normalizes poll JSON `{ events: [] }` into the array shape `subscribeDeviceEvents` expects. */
export function createPollEventsFetch(fetchImpl: typeof fetch): typeof fetch {
  return async (input, init) => {
    const response = await fetchImpl(input, init)
    const url =
      typeof input === 'string'
        ? input
        : input instanceof Request
          ? input.url
          : String(input)
    if (!url.includes('/events/poll') || !response.ok) {
      return response
    }
    const cloned = response.clone()
    let body: unknown
    try {
      body = await cloned.json()
    } catch {
      return response
    }
    if (
      typeof body === 'object' &&
      body !== null &&
      Array.isArray((body as { events?: unknown }).events)
    ) {
      const events = (body as { events: unknown[] }).events
      return new Response(JSON.stringify(events), {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      })
    }
    return response
  }
}