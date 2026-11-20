import { createRequire } from 'node:module'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const {
  applyNetworkSecurityManifest,
  DEBUG_NETWORK_SECURITY_XML,
  loopbackNetworkSecuritySourcePath,
  NETWORK_XML_RESOURCE,
  writeAndroidNetworkSecurityResources,
} = require('../../modules/plix-pinned-http/app.plugin.js')

const mobileRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const xmlPath = loopbackNetworkSecuritySourcePath(mobileRoot)

describe('pinned playback loopback network security', () => {
  it('release XML allows cleartext only for loopback domains, not base-config', () => {
    expect(existsSync(xmlPath)).toBe(true)
    const xml = readFileSync(xmlPath, 'utf8')
    expect(xml).not.toMatch(/<base-config[^>]*cleartextTrafficPermitted="true"/)
    expect(xml).toMatch(/<domain includeSubdomains="false">127\.0\.0\.1<\/domain>/)
    expect(xml).toContain('cleartextTrafficPermitted="true"')
  })

  it('sets android:networkSecurityConfig on the main application', () => {
    const app = { $: {} as Record<string, string> }
    applyNetworkSecurityManifest(app)
    expect(app.$['android:networkSecurityConfig']).toBe(
      `@xml/${NETWORK_XML_RESOURCE.replace('.xml', '')}`,
    )
  })

  it('throws when android:networkSecurityConfig is already set to another value', () => {
    const app = {
      $: { 'android:networkSecurityConfig': '@xml/other_network_security' },
    }
    expect(() => applyNetworkSecurityManifest(app)).toThrow(
      /android:networkSecurityConfig already set/,
    )
  })

  it('writes release loopback XML and debug cleartext overrides', () => {
    const platformRoot = mkdtempSync(path.join(os.tmpdir(), 'plix-android-'))
    writeAndroidNetworkSecurityResources(platformRoot, mobileRoot)

    const releaseXml = readFileSync(
      path.join(platformRoot, 'app/src/main/res/xml', NETWORK_XML_RESOURCE),
      'utf8',
    )
    expect(releaseXml).toEqual(readFileSync(xmlPath, 'utf8'))

    for (const variant of ['debug', 'debugOptimized'] as const) {
      const debugXml = readFileSync(
        path.join(platformRoot, `app/src/${variant}/res/xml`, NETWORK_XML_RESOURCE),
        'utf8',
      )
      expect(debugXml).toBe(DEBUG_NETWORK_SECURITY_XML)
      expect(debugXml).toMatch(/<base-config cleartextTrafficPermitted="true"\s*\/>/)
    }
  })
})