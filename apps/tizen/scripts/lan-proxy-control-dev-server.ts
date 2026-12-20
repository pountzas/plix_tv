// fallow-ignore-file unused-file -- dev entry; see native/lan-pinned-proxy/README.md
/**
 * Dev-only control plane matching native/lan-pinned-proxy (emulator / simulator).
 * Run: npx tsx scripts/lan-proxy-control-dev-server.ts
 */
import { createServer, type IncomingMessage } from 'node:http'
import { startLanPinnedProxyServer } from '../../web-tv/src/platform/node/lanPinnedProxyServer'
import {
  handleTvPairControlRoute,
  type TvPairControlActive,
} from './lan-proxy-tv-pair-control'

const CONTROL_HOST = '127.0.0.1'
const CONTROL_PORT = 37654

let active: {
  upstreamBaseUrl: string
  certSha256: string
  proxy: Awaited<ReturnType<typeof startLanPinnedProxyServer>>
} | null = null

let tvPairActive: TvPairControlActive | null = null

function activeKey(): string | null {
  if (!active) {
    return null
  }
  return `${active.upstreamBaseUrl}\u0000${active.certSha256}`
}

async function closeActive(): Promise<void> {
  if (!active) {
    return
  }
  await active.proxy.close()
  active = null
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, string>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? (JSON.parse(text) as Record<string, string>) : {})
      } catch (error) {
        reject(error instanceof Error ? error : new Error('invalid json body'))
      }
    })
    req.on('error', reject)
  })
}

const server = createServer((req, res) => {
  void (async () => {
    try {
      const path = req.url ?? ''
      if (req.method === 'GET' && path === '/v1/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true }))
        return
      }
      if (req.method === 'POST' && path === '/v1/stop') {
        await closeActive()
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true }))
        return
      }
      if (
        await handleTvPairControlRoute(req, res, {
          path,
          readJsonBody,
          getActive: () => tvPairActive,
          setActive: (next) => {
            tvPairActive = next
          },
        })
      ) {
        return
      }
      if (req.method === 'POST' && path === '/v1/start') {
        const body = await readJsonBody(req)
        const upstreamBaseUrl = body.upstreamBaseUrl
        const certSha256 = body.certSha256
        if (!upstreamBaseUrl || !certSha256) {
          res.writeHead(400, { 'Content-Type': 'text/plain' })
          res.end('upstreamBaseUrl and certSha256 required')
          return
        }
        const key = `${upstreamBaseUrl}\u0000${certSha256}`
        if (active && activeKey() === key) {
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ proxyBaseUrl: active.proxy.proxyBaseUrl }))
          return
        }
        await closeActive()
        const proxy = await startLanPinnedProxyServer({
          upstreamBaseUrl,
          certSha256,
          host: '127.0.0.1',
        })
        active = { upstreamBaseUrl, certSha256, proxy }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ proxyBaseUrl: proxy.proxyBaseUrl }))
        return
      }
      res.writeHead(404)
      res.end('not found')
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain' })
      res.end(error instanceof Error ? error.message : 'control failed')
    }
  })()
})

server.listen(CONTROL_PORT, CONTROL_HOST, () => {
  console.log(
    `Tizen LAN proxy control dev server at http://${CONTROL_HOST}:${CONTROL_PORT}`,
  )
})