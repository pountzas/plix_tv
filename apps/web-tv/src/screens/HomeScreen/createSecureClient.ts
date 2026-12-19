import { createClient, type PlixApiClient } from '@plix/api'
import type { SecureFetchInit } from '../../platform/types'

export function createSecureFetchImpl(
  secureFetch: (init: SecureFetchInit) => Promise<Response>,
): typeof fetch {
  return (input, init) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof Request
          ? input.url
          : String(input)
    const headers = new Headers(init?.headers)
    return secureFetch({
      url,
      method: init?.method,
      headers: Object.fromEntries(headers.entries()),
      body: init?.body ?? null,
    })
  }
}

export function createSecureApiClient(
  baseUrl: string,
  token: string,
  secureFetch: (init: SecureFetchInit) => Promise<Response>,
): PlixApiClient {
  return createClient({
    baseUrl,
    token,
    fetchImpl: createSecureFetchImpl(secureFetch),
  })
}