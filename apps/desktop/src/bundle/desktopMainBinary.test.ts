import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const tauriDir = join(here, '../../src-tauri')

describe('desktop Windows main binary name', () => {
  it('sets mainBinaryName to match productName instead of the default Cargo package exe', () => {
    const conf = JSON.parse(
      readFileSync(join(tauriDir, 'tauri.conf.json'), 'utf8'),
    ) as {
      productName: string
      mainBinaryName?: string
      identifier: string
    }
    const cargoToml = readFileSync(join(tauriDir, 'Cargo.toml'), 'utf8')

    expect(conf.productName).toBe('Plix TV')
    expect(conf.identifier).toBe('com.plixtv.desktop')
    expect(conf.mainBinaryName).toBe('Plix TV')
    expect(cargoToml).toMatch(/^name = "app"$/m)
    expect(conf.mainBinaryName).not.toBe('app')
  })
})