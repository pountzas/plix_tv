// @vitest-environment node

import { createHash, X509Certificate } from 'node:crypto'
import { createServer } from 'node:https'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import selfsigned from 'selfsigned'
import {
  openPinnedTlsSocket,
  startLanPinnedProxyServer,
} from './lanPinnedProxyServer'
import { certPinsMatch } from '../certPin'

function certSha256HexFromPem(pem: string): string {
  const cert = new X509Certificate(pem)
  return createHash('sha256').update(cert.raw).digest('hex')
}

describe('startLanPinnedProxyServer', () => {
  const pems = selfsigned.generate(
    [{ name: 'commonName', value: 'plix.local' }],
    { days: 1, keySize: 2048 },
  )
  let upstreamBaseUrl = ''
  let pinnedHex = ''
  let upstreamServer: ReturnType<typeof createServer>

  beforeAll(async () => {
    pinnedHex = certSha256HexFromPem(pems.cert)
    upstreamServer = createServer(
      { cert: pems.cert, key: pems.private },
      (_req, res) => {
        res.writeHead(200, { 'content-type': 'text/plain' })
        res.end('proxied-ok')
      },
    )
    await new Promise<void>((resolve, reject) => {
      upstreamServer.once('error', reject)
      upstreamServer.listen(0, '127.0.0.1', () => {
        resolve()
      })
    })
    const address = upstreamServer.address()
    if (!address || typeof address === 'string') {
      throw new Error('upstream bind failed')
    }
    upstreamBaseUrl = `https://127.0.0.1:${address.port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      upstreamServer.close(() => {
        resolve()
      })
    })
  })

  test('forwards loopback HTTP to pinned upstream HTTPS', async () => {
    const proxy = await startLanPinnedProxyServer({
      upstreamBaseUrl,
      certSha256: pinnedHex,
    })
    try {
      const response = await fetch(`${proxy.proxyBaseUrl}/health`)
      expect(response.status).toBe(200)
      expect(await response.text()).toBe('proxied-ok')
    } finally {
      await proxy.close()
    }
  })

  test('certPinsMatch disagrees with fixture wrong pin', () => {
    expect(certPinsMatch(pinnedHex, 'f'.repeat(64))).toBe(false)
  })

  test('openPinnedTlsSocket refuses wrong pin', async () => {
    await expect(
      openPinnedTlsSocket(new URL(upstreamBaseUrl), 'f'.repeat(64)),
    ).rejects.toThrow(/certificate pin mismatch/)
  })

  test('loopback proxy returns 502 when upstream pin does not match', async () => {
    const wrongPin = 'f'.repeat(64)
    const proxy = await startLanPinnedProxyServer({
      upstreamBaseUrl,
      certSha256: wrongPin,
    })
    try {
      const response = await fetch(`${proxy.proxyBaseUrl}/health`)
      expect(response.status).toBe(502)
    } finally {
      await proxy.close()
    }
  })
})