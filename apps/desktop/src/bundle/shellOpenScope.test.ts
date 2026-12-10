import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const tauriDir = join(here, '../../src-tauri')

describe('desktop shell open scope', () => {
  it('pins https-only open in tauri.conf.json and the default capability', () => {
    const conf = JSON.parse(
      readFileSync(join(tauriDir, 'tauri.conf.json'), 'utf8'),
    ) as {
      plugins?: { shell?: { open?: string } }
    }
    expect(conf.plugins?.shell?.open).toBe('https://[^\\s]+')

    const capability = JSON.parse(
      readFileSync(join(tauriDir, 'capabilities/default.json'), 'utf8'),
    ) as {
      permissions: Array<
        | string
        | {
            identifier: string
            allow?: Array<{ url: string }>
          }
      >
    }
    const shellOpen = capability.permissions.find(
      (entry) =>
        typeof entry === 'object' && entry.identifier === 'shell:allow-open',
    )
    expect(shellOpen).toEqual({
      identifier: 'shell:allow-open',
      allow: [{ url: 'https://**' }],
    })
    expect(capability.permissions).not.toContain('shell:allow-open')
  })
})