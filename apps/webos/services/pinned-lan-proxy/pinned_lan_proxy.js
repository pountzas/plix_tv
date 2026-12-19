// fallow-ignore-file unused-file -- webOS JS service entry registered by ares-package
const Service = require('webos-service')
const crypto = require('crypto')
const http = require('http')
const https = require('https')
const tls = require('tls')
const url = require('url')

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
  return crypto.createHash('sha256').update(peerCertificate.raw).digest('hex')
}

function filterRequestHeaders(headers) {
  const out = {}
  for (const key of Object.keys(headers)) {
    const value = headers[key]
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
  return new Promise(function onReadBody(resolve, reject) {
    const chunks = []
    req.on('data', function onData(chunk) {
      chunks.push(chunk)
    })
    req.on('end', function onEnd() {
      resolve(Buffer.concat(chunks))
    })
    req.on('error', reject)
  })
}

function openPinnedTlsSocket(upstream, expectedPin) {
  const pin = normalizeCertSha256(expectedPin)
  return new Promise(function onOpen(resolve, reject) {
    const socket = tls.connect({
      host: upstream.hostname,
      port: upstream.port || 443,
      servername: PLIX_LAN_TLS_SERVER_NAME,
      rejectUnauthorized: false,
    })
    socket.once('secureConnect', function onSecureConnect() {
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

  const server = http.createServer(function onRequest(req, res) {
    if (!req.url) {
      res.statusCode = 400
      res.end('missing url')
      return
    }
    const upstreamTarget = upstreamBase + req.url
    const upstreamParts = url.parse(upstreamTarget)
    const upstreamHostname = upstreamParts.hostname
    let upstreamPort = 80
    if (upstreamParts.port) {
      upstreamPort = Number(upstreamParts.port)
    } else if (upstreamParts.protocol === 'https:') {
      upstreamPort = 443
    }
    const upstreamPath =
      (upstreamParts.pathname || '/') + (upstreamParts.search || '')
    const method = req.method || 'GET'
    const bodyPromise =
      method !== 'GET' && method !== 'HEAD' ? readBody(req) : Promise.resolve(null)

    bodyPromise
      .then(function onBody(body) {
        const headers = filterRequestHeaders(req.headers)
        const socketTarget = {
          hostname: upstreamHostname,
          port: upstreamPort,
        }
        return openPinnedTlsSocket(socketTarget, expectedPin).then(function onSocket(pinnedSocket) {
          return new Promise(function onPipe(resolve) {
            let settled = false
            const finish = function finishPipe(error) {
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
              if (pinnedSocket) {
                pinnedSocket.destroy()
              }
              resolve()
            }
            const upstreamReq = https.request(
              {
                protocol: upstreamParts.protocol,
                hostname: upstreamHostname,
                port: upstreamPort,
                path: upstreamPath,
                method: method,
                headers: headers,
                createConnection: function createConnection() {
                  return pinnedSocket
                },
                rejectUnauthorized: false,
                servername: PLIX_LAN_TLS_SERVER_NAME,
              },
              function onUpstreamRes(upstreamRes) {
                res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers)
                upstreamRes.on('error', function onUpstreamResError(error) {
                  upstreamReq.destroy()
                  finish(error)
                })
                upstreamRes.pipe(res)
                upstreamRes.on('end', function onUpstreamEnd() {
                  finish()
                })
              }
            )
            upstreamReq.on('error', finish)
            res.on('close', function onClientClose() {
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
        })
      })
      .catch(function onProxyError(error) {
        if (!res.headersSent) {
          res.statusCode = 502
          res.end(error instanceof Error ? error.message : 'upstream failed')
        } else {
          res.destroy()
        }
      })
  })

  return new Promise(function onListen(resolve, reject) {
    server.listen(0, host, function onBound() {
      const address = server.address()
      if (!address || typeof address === 'string') {
        reject(new Error('proxy failed to bind'))
        return
      }
      resolve({
        proxyBaseUrl: 'http://' + host + ':' + address.port,
        close: function closeProxy() {
          return new Promise(function onClose(closeResolve, closeReject) {
            server.close(function onClosed(error) {
              if (error) {
                closeReject(error)
                return
              }
              closeResolve()
            })
          })
        },
      })
    })
    server.on('error', reject)
  })
}

function activeConfigKey() {
  if (!active) {
    return null
  }
  return active.upstreamBaseUrl + '\u0000' + active.certSha256
}

function closeActive() {
  if (!active) {
    return Promise.resolve()
  }
  const closing = active.server.close()
  active = null
  return closing
}

let active = null

const service = new Service('tv.plix.app.pinnedlanproxy')

service.register('start', function onStart(message) {
  const respond = function respond(payload) {
    message.respond(payload)
  }
  const upstreamBaseUrl = message.payload.upstreamBaseUrl
  const certSha256 = message.payload.certSha256
  if (!upstreamBaseUrl || !certSha256) {
    respond({
      returnValue: false,
      errorText: 'upstreamBaseUrl and certSha256 required',
    })
    return
  }
  const normalizedUpstream = stripTrailingSlash(upstreamBaseUrl)
  const normalizedPin = normalizeCertSha256(certSha256)
  const desiredKey = normalizedUpstream + '\u0000' + normalizedPin
  if (active && activeConfigKey() === desiredKey) {
    respond({
      returnValue: true,
      proxyBaseUrl: active.server.proxyBaseUrl,
    })
    return
  }
  closeActive()
    .then(function onClosed() {
      return startLanPinnedProxyServer({
        upstreamBaseUrl: normalizedUpstream,
        certSha256: normalizedPin,
        host: '127.0.0.1',
      })
    })
    .then(function onStarted(server) {
      active = {
        upstreamBaseUrl: normalizedUpstream,
        certSha256: normalizedPin,
        server: server,
      }
      respond({
        returnValue: true,
        proxyBaseUrl: server.proxyBaseUrl,
      })
    })
    .catch(function onStartError(error) {
      respond({
        returnValue: false,
        errorText: error instanceof Error ? error.message : 'start failed',
      })
    })
})

service.register('stop', function onStop(message) {
  closeActive()
    .then(function onStopped() {
      message.respond({ returnValue: true })
    })
    .catch(function onStopError(error) {
      message.respond({
        returnValue: false,
        errorText: error instanceof Error ? error.message : 'stop failed',
      })
    })
})