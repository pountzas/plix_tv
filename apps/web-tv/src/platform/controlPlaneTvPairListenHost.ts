import type { TvPairPushBody } from '@plix/api'
import type { TvPairListenHost, TvPairListenSession } from './tvPairListenHost'

const CONTROL_BASE = 'http://127.0.0.1:37654'

type FetchLike = typeof fetch

async function postJson(
  fetchImpl: FetchLike,
  path: string,
  body: Record<string, string | number>,
): Promise<Response> {
  return fetchImpl(`${CONTROL_BASE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export function createControlPlaneTvPairListenHost(fetchImpl: FetchLike = fetch): TvPairListenHost {
  return {
    startTvPairListen: async (options): Promise<TvPairListenSession | null> => {
      const start = await postJson(fetchImpl, '/v1/tv-pair/start', {
        secret: options.secret,
        expiresAtMs: options.expiresAtMs,
      })
      if (!start.ok) {
        return null
      }
      const started = (await start.json()) as { listenUrl?: string }
      const listenUrl = started.listenUrl?.trim()
      if (!listenUrl) {
        return null
      }
      let closed = false
      let pollTimer: ReturnType<typeof setInterval> | null = null

      const stopPolling = (): void => {
        if (pollTimer !== null) {
          clearInterval(pollTimer)
          pollTimer = null
        }
      }

      pollTimer = setInterval(() => {
        if (closed) {
          return
        }
        void (async () => {
          const pendingResponse = await fetchImpl(`${CONTROL_BASE}/v1/tv-pair/pending`)
          if (!pendingResponse.ok) {
            return
          }
          const pending = (await pendingResponse.json()) as { push: TvPairPushBody | null }
          if (pending.push !== null) {
            stopPolling()
            await options.onPush(pending.push)
          }
        })()
      }, 400)

      return {
        listenUrl,
        close: async () => {
          closed = true
          stopPolling()
          await postJson(fetchImpl, '/v1/tv-pair/stop', {})
        },
      }
    },
  }
}