import { createHash } from 'node:crypto'
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http'
import {
  request as httpsRequest,
  type RequestOptions as HttpsRequestOptions,
} from 'node:https'
import tls from 'node:tls'
import { normalizeCertSha256 } from '../certPin'
import { stripTrailingSlash } from '../lanProxyUrls'

/** CN on the media-server LAN certificate (see crates/media-server tls.rs). */
export const PLIX_LAN_TLS_SERVER_NAME = 'plix.local'

export type LanPinnedProxyServerOptions = {
  upstreamBaseUrl: string
  certSha256: string
  host?: string
}

export type LanPinnedProxyServer = {
  proxyBaseUrl: string
  close: () => Promise<void>
}

export function leafCertSha256Hex(peerCertificate: { raw: Buffer }): string {
  return createHash('sha256').update(peerCertificate.raw).digest('hex')
}

export function openPinnedTlsSocket(
  upstream: URL,
  expectedPin: string,
): Promise<tls.TLSSocket> {
  const pin = normalizeCertSha256(expectedPin)
  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      host: upstream.hostname,
      port: upstream.port === '' ? 443 : Number(upstream.port),
      servername: PLIX_LAN_TLS_SERVER_NAME,
      rejectUnauthorized: false,
    })
    socket.once('secureConnect', () => {
      const peer = socket.getPeerCertificate(true)
      if (peer.raw.length === 0) {
        const error = new Error('missing peer certificate')
        socket.destroy(error)
        reject(error)
        return
      }
      const got = leafCertSha256Hex(peer)
      if (got !== pin) {
        const error = new Error('certificate pin mismatch')
        socket.destroy(error)
        reject(error)
        return
      }
      resolve(socket)
    })
    socket.once('error', reject)
  })
}

export function createPinnedUpstreamTlsOptions(
  expectedPin: string,
): Pick<HttpsRequestOptions, 'rejectUnauthorized' | 'servername' | 'checkServerIdentity'> {
  const pin = normalizeCertSha256(expectedPin)
  return {
    rejectUnauthorized: false,
    servername: PLIX_LAN_TLS_SERVER_NAME,
    checkServerIdentity: (_host, cert) => {
      if (cert.raw.length === 0) {
        return new Error('missing peer certificate')
      }
      const got = leafCertSha256Hex(cert)
      if (got !== pin) {
        return new Error('certificate pin mismatch')
      }
      return undefined
    },
  }
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      chunks.push(chunk)
    })
    req.on('end', () => {
      resolve(Buffer.concat(chunks))
    })
    req.on('error', reject)
  })
}

function filterRequestHeaders(
  headers: IncomingMessage['headers'],
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue
    }
    const lower = key.toLowerCase()
    if (lower === 'host' || lower === 'connection') {
      continue
    }
    out[key] = Array.isArray(value) ? value.join(', ') : value
  }
  return out
}

export async function startLanPinnedProxyServer(
  options: LanPinnedProxyServerOptions,
): Promise<LanPinnedProxyServer> {
  const upstreamBase = stripTrailingSlash(options.upstreamBaseUrl)
  const expectedPin = normalizeCertSha256(options.certSha256)
  const host = options.host ?? '127.0.0.1'
  async function handleProxyRequest(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    if (!req.url) {
      res.statusCode = 400
      res.end('missing url')
      return
    }
    const upstreamTarget = `${upstreamBase}${req.url}`
    const upstreamParts = new URL(upstreamTarget)
    let body: Buffer | undefined
    if (req.method && !['GET', 'HEAD'].includes(req.method)) {
      body = await readBody(req)
    }
    const headers = filterRequestHeaders(req.headers)
    let activeSocket: tls.TLSSocket | undefined
    try {
      const pinnedSocket = await openPinnedTlsSocket(upstreamParts, expectedPin)
      activeSocket = pinnedSocket
      await new Promise<void>((resolve) => {
        let settled = false
        const finish = (error?: Error) => {
          if (settled) {
            return
          }
          settled = true
          if (error && !res.writableEnded) {
            if (!res.headersSent) {
              res.statusCode = 502
              res.end(error.message)
            } else {
              res.destroy()
            }
          }
          resolve()
        }
        const upstreamReq = httpsRequest(
          {
            protocol: upstreamParts.protocol,
            hostname: upstreamParts.hostname,
            port: upstreamParts.port,
            path: `${upstreamParts.pathname}${upstreamParts.search}`,
            method: req.method,
            headers,
            createConnection: () => pinnedSocket,
            ...createPinnedUpstreamTlsOptions(expectedPin),
          },
          (upstreamRes) => {
            res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers)
            upstreamRes.on('error', (error) => {
              upstreamReq.destroy()
              finish(error)
            })
            upstreamRes.pipe(res)
            upstreamRes.on('end', () => {
              finish()
            })
          },
        )
        upstreamReq.on('error', (error) => {
          finish(error)
        })
        res.on('close', () => {
          if (!res.writableEnded) {
            upstreamReq.destroy()
            finish(new Error('client aborted'))
          }
        })
        if (body) {
          upstreamReq.write(body)
        }
        upstreamReq.end()
      })
    } catch (error) {
      if (!res.headersSent) {
        res.statusCode = 502
        res.end(error instanceof Error ? error.message : 'upstream failed')
      } else {
        res.destroy()
      }
    } finally {
      activeSocket?.destroy()
    }
  }

  const server: Server = createServer((req, res) => {
    void handleProxyRequest(req, res)
  })

  await new Promise<void>((resolve, reject) => {
    server.listen(0, host, () => {
      resolve()
    })
    server.on('error', reject)
  })

  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('proxy failed to bind')
  }
  const proxyBaseUrl = `http://${host}:${address.port}`

  return {
    proxyBaseUrl,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error)
            return
          }
          resolve()
        })
      })
    },
  }
}