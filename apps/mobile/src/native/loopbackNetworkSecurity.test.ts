import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const mobileRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const xmlPath = path.join(
  mobileRoot,
  'modules/plix-pinned-http/loopback-network-security.xml',
)

describe('pinned playback loopback network security', () => {
  it('allows cleartext HTTP to 127.0.0.1 for the loopback proxy', () => {
    expect(existsSync(xmlPath)).toBe(true)
    const xml = readFileSync(xmlPath, 'utf8')
    expect(xml).toContain('127.0.0.1')
    expect(xml).toContain('cleartextTrafficPermitted="true"')
  })
})