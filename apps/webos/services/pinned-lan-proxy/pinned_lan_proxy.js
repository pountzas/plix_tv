const webos = require('webos-service')
const { createHash } = require('node:crypto')
const { createServer } = require('node:http')
const { request: httpsRequest } = require('node:https')
const tls = require('node:tls')

const PLIX_LAN_TLS_SERVER_NAME = 'plix.local'

const CERT_SHA256_RE = /^[0-9a-f]{64}$/

function normalizeCertSha256(value) {
  const hex = String(value).trim().toLowerCase()
  if (!CERT_SHA256_RE.test(hex)) {
    throw new Error('invalid certSha256')
  }
  return hex
}

function stripTrailingSlash(url) {
  return url.endsWith('/') ? url.slice(0, -1) : url
}

function leafCertSha256Hex(peerCertificate) {
  return createHash('sha256').update(peerCertificate.raw).digest('hex')
}

function filterRequestHeaders(headers) {
  const out = {}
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

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => {
      chunks.push(chunk)
    })
    req.on('end', () => {
      resolve(Buffer.concat(chunks))
    })
    req.on('error', reject)
  })
}

function openPinnedTlsSocket(upstream, expectedPin) {
  const pin = normalizeCertSha256(expectedPin)
  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      host: upstream.hostname,
      port: upstream.port || 443,
      servername: PLIX_LAN_TLS_SERVER_NAME,
      rejectUnauthorized: false,
    })
    socket.once('secureConnect', () => {
      const peer = socket.getPeerCertificate(true)
      if (!peer || !peer.raw) {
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

function startLanPinnedProxyServer(options) {
  const upstreamBase = stripTrailingSlash(options.upstreamBaseUrl)
  const expectedPin = normalizeCertSha256(options.certSha256)
  const host = options.host || '127.0.0.1'

  const server = createServer(async (req, res) => {
    if (!req.url) {
      res.statusCode = 400
      res.end('missing url')
      return
    }
    const upstreamTarget = `${upstreamBase}${req.url}`
    const upstreamParts = new URL(upstreamTarget)
    let body
    if (req.method && !['GET', 'HEAD'].includes(req.method)) {
      body = await readBody(req)
    }
    const headers = filterRequestHeaders(req.headers)
  let pinnedSocket
  try {
    pinnedSocket = await openPinnedTlsSocket(upstreamParts, expectedPin)
    await new Promise((resolve) => {
      const upstreamReq = httpsRequest(
        {
          protocol: upstreamParts.protocol,
          hostname: upstreamParts.hostname,
          port: upstreamParts.port,
          path: `${upstreamParts.pathname}${upstreamParts.search}`,
          method: req.method,
          headers,
          createConnection: () => pinnedSocket,
          rejectUnauthorized: false,
          servername: PLIX_LAN_TLS_SERVER_NAME,
        },
        (upstreamRes) => {
          res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers)
          upstreamRes.pipe(res)
          upstreamRes.on('end', resolve)
        },
      )
      upstreamReq.on('error', (error) => {
        res.statusCode = 502
        res.end(error.message)
        resolve()
      })
      if (body) {
        upstreamReq.write(body)
      }
      upstreamReq.end()
    })
  } catch (error) {
    res.statusCode = 502
    res.end(error instanceof Error ? error.message : 'upstream failed')
  } finally {
    pinnedSocket?.destroy()
  }
  })

  return new Promise((resolve, reject) => {
    server.listen(0, host, () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        reject(new Error('proxy failed to bind'))
        return
      }
      resolve({
        proxyBaseUrl: `http://${host}:${address.port}`,
        close: () =>
          new Promise((closeResolve, closeReject) => {
            server.close((error) => {
              if (error) {
                closeReject(error)
                return
              }
              closeResolve()
            })
          }),
      })
    })
    server.on('error', reject)
  })
}

let active = null

const service = new webos.Service('tv.plix.app.pinnedlanproxy')

service.register('start', async (message) => {
  try {
    const upstreamBaseUrl = message.payload.upstreamBaseUrl
    const certSha256 = message.payload.certSha256
    if (!upstreamBaseUrl || !certSha256) {
      message.respond({
        returnValue: false,
        errorText: 'upstreamBaseUrl and certSha256 required',
      })
      return
    }
    if (active) {
      message.respond({
        returnValue: true,
        proxyBaseUrl: active.proxyBaseUrl,
      })
      return
    }
    active = await startLanPinnedProxyServer({
      upstreamBaseUrl,
      certSha256,
      host: '127.0.0.1',
    })
    message.respond({
      returnValue: true,
      proxyBaseUrl: active.proxyBaseUrl,
    })
  } catch (error) {
    message.respond({
      returnValue: false,
      errorText: error instanceof Error ? error.message : 'start failed',
    })
  }
})