import { parseTvPairPushBody, type TvPairPushBody } from '@plix/api'

export type TvPairListenHandlerOptions = {
  secret: string
  expiresAtMs: number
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

function readBody(req: IncomingLike): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: unknown) => {
      if (Buffer.isBuffer(chunk)) {
        chunks.push(chunk)
      }
    })
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', (error: unknown) => {
      reject(error instanceof Error ? error : new Error('read body failed'))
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
    const path = (req.url ?? '').split('?')[0] ?? ''
    if (req.method !== 'POST' || path !== '/pair') {
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      res.end('not found')
      return
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(await readBody(req)) as unknown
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
      res.writeHead(204)
      res.end()
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain' })
      res.end('error')
    }
  })()
}