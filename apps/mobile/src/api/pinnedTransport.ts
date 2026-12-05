import { pinnedFetch, type PinnedFetchOptions } from 'plix-pinned-http'

export type NativeRequestInit = RequestInit & {
  certSha256?: string | null
  trustOnFirstUse?: boolean
}

function headersFromInit(init?: RequestInit): Record<string, string> {
  if (init?.headers === undefined) {
    return {}
  }
  if (init.headers instanceof Headers) {
    return Object.fromEntries(init.headers.entries())
  }
  if (Array.isArray(init.headers)) {
    return Object.fromEntries(init.headers)
  }
  return { ...init.headers }
}

export function createPinnedNativeFetch(
  certSha256: string | null,
  trustOnFirstUse = false,
): typeof fetch {
  return async (input, init) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url
    const method = init?.method ?? 'GET'
    const headers = headersFromInit(init)
    const requestBody = init?.body
    const body =
      typeof requestBody === 'string'
        ? requestBody
        : requestBody == null
          ? null
          : JSON.stringify(requestBody)

  const options: PinnedFetchOptions = {
      method,
      headers,
      body,
      certSha256,
      trustOnFirstUse,
    }
    const result = await pinnedFetch(url, options)
    return new Response(result.body, {
      status: result.status,
      headers: { 'content-type': 'application/json' },
    })
  }
}
