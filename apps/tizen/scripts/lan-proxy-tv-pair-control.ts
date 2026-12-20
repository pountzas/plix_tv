// fallow-ignore-file unused-file -- dev control routes; imported by lan-proxy-control-dev-server.ts
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { TvPairPushBody } from '../../../packages/plix-api/src/qrPairing'
import { startTvPairListenServer } from '../../web-tv/src/platform/node/startTvPairListenServer'

export type TvPairControlActive = {
  secret: string
  server: Awaited<ReturnType<typeof startTvPairListenServer>>
  pending: TvPairPushBody | null
}

type JsonBodyReader = (req: IncomingMessage) => Promise<Record<string, string>>

type TvPairStore = {
  getActive: () => TvPairControlActive | null
  setActive: (next: TvPairControlActive | null) => void
}

function handleTvPairPending(
  method: string,
  path: string,
  res: ServerResponse,
  store: TvPairStore,
): boolean {
  if (method !== 'GET' || path !== '/v1/tv-pair/pending') {
    return false
  }
  const active = store.getActive()
  const pending = active?.pending ?? null
  if (pending && active) {
    store.setActive({ ...active, pending: null })
  }
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ push: pending }))
  return true
}

async function handleTvPairStop(
  method: string,
  path: string,
  res: ServerResponse,
  store: TvPairStore,
): Promise<boolean> {
  if (method !== 'POST' || path !== '/v1/tv-pair/stop') {
    return false
  }
  const active = store.getActive()
  if (active) {
    await active.server.close()
    store.setActive(null)
  }
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ ok: true }))
  return true
}

async function handleTvPairStart(
  method: string,
  path: string,
  req: IncomingMessage,
  res: ServerResponse,
  store: TvPairStore,
  readJsonBody: JsonBodyReader,
): Promise<boolean> {
  if (method !== 'POST' || path !== '/v1/tv-pair/start') {
    return false
  }
  const body = await readJsonBody(req)
  const secret = body.secret
  const expiresAtMs = Number(body.expiresAtMs)
  if (!secret || !Number.isFinite(expiresAtMs)) {
    res.writeHead(400, { 'Content-Type': 'text/plain' })
    res.end('secret and expiresAtMs required')
    return true
  }
  const previous = store.getActive()
  if (previous) {
    await previous.server.close()
  }
  const listen = await startTvPairListenServer({
    secret,
    expiresAtMs,
    host: '0.0.0.0',
    onPush: (push) => {
      const current = store.getActive()
      if (current) {
        store.setActive({ ...current, pending: push })
      }
      return Promise.resolve()
    },
  })
  store.setActive({ secret, server: listen, pending: null })
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ listenUrl: listen.listenUrl }))
  return true
}

export async function handleTvPairControlRoute(
  req: IncomingMessage,
  res: ServerResponse,
  input: {
    path: string
    readJsonBody: JsonBodyReader
    getActive: () => TvPairControlActive | null
    setActive: (next: TvPairControlActive | null) => void
  },
): Promise<boolean> {
  const method = req.method ?? 'GET'
  const store: TvPairStore = {
    getActive: input.getActive,
    setActive: input.setActive,
  }
  if (handleTvPairPending(method, input.path, res, store)) {
    return true
  }
  if (await handleTvPairStop(method, input.path, res, store)) {
    return true
  }
  if (
    await handleTvPairStart(method, input.path, req, res, store, input.readJsonBody)
  ) {
    return true
  }
  return false
}