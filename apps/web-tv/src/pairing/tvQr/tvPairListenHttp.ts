import { parseTvPairPushBody, type TvPairPushBody } from '@plix/api'

export type TvPairListenHttpSession = {
  pushConsumed: boolean
}

export type TvPairListenHandlerOptions = {
  secret: string
  expiresAtMs: number
  session?: TvPairListenHttpSession
  maxBodyBytes?: number
  onPush: (body: TvPairPushBody) => Promise<void>
}

type IncomingLike = {
  method?: string
  url?: string
  on: (event: string, listener: (...args: unknown[]) => void) => void
}

type ResponseLike = {
  writeHead: (status: number, headers?: Record<string, string>) => void
  end: (body?: string) => void
}

const DEFAULT_MAX_BODY_BYTES = 65_536

type ReadBodyResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'too_large' | 'read_error' }

function readBody(req: IncomingLike, maxBytes: number): Promise<ReadBodyResult> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (chunk: unknown) => {
      if (!Buffer.isBuffer(chunk)) {
        return
      }
      total += chunk.length
      if (total > maxBytes) {
        resolve({ ok: false, reason: 'too_large' })
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      resolve({ ok: true, text: Buffer.concat(chunks).toString('utf8') })
    })
    req.on('error', () => {
      resolve({ ok: false, reason: 'read_error' })
    })
  })
}

export function handleTvPairListenHttpRequest(
  req: IncomingLike,
  res: ResponseLike,
  options: TvPairListenHandlerOptions,
): void {
  void (async () => {
    if (Date.now() > options.expiresAtMs) {
      res.writeHead(410, { 'Content-Type': 'text/plain' })
      res.end('expired')
      return
    }
    if (options.session?.pushConsumed === true) {
      res.writeHead(410, { 'Content-Type': 'text/plain' })
      res.end('secret consumed')
      return
    }
    const path = (req.url ?? '').split('?')[0] ?? ''
    if (req.method !== 'POST' || path !== '/pair') {
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      res.end('not found')
      return
    }
    const bodyRead = await readBody(
      req,
      options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES,
    )
    if (!bodyRead.ok) {
      if (bodyRead.reason === 'too_large') {
        res.writeHead(413, { 'Content-Type': 'text/plain' })
        res.end('payload too large')
        return
      }
      res.writeHead(400, { 'Content-Type': 'text/plain' })
      res.end('read body failed')
      return
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(bodyRead.text) as unknown
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain' })
      res.end('bad json')
      return
    }
    const body = parseTvPairPushBody(parsed, options.secret)
    if (body === null) {
      res.writeHead(403, { 'Content-Type': 'text/plain' })
      res.end('forbidden')
      return
    }
    try {
      await options.onPush(body)
      if (options.session) {
        options.session.pushConsumed = true
      }
      res.writeHead(204)
      res.end()
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain' })
      res.end('error')
    }
  })()
}