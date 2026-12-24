// @vitest-environment jsdom

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function pngDimensions(filePath: string): { width: number; height: number } {
  const buf = readFileSync(filePath)
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  }
}

describe('webOS appinfo.json', () => {
  test('is valid JSON with required web app fields', () => {
    const raw = readFileSync(join(root, 'appinfo.json'), 'utf8')
    const info = JSON.parse(raw) as Record<string, unknown>

    expect(info.type).toBe('web')
    expect(info.main).toBe('index.html')
    expect(info.resolution).toBe('1920x1080')
    expect(info.disableBackHistoryAPI).toBe(true)
    expect(info.title).toBe('Plix')
    expect(info.vendor).toBe('Plix')
    expect(typeof info.id).toBe('string')
    expect(String(info.id).length).toBeGreaterThan(0)
    expect(info.icon).toBe('icon.png')
    expect(info.largeIcon).toBe('largeIcon.png')
  })

  test('icon assets exist at declared sizes', () => {
    const icon = pngDimensions(join(root, 'icon.png'))
    const largeIcon = pngDimensions(join(root, 'largeIcon.png'))

    expect(icon).toEqual({ width: 80, height: 80 })
    expect(largeIcon).toEqual({ width: 130, height: 130 })
  })
})