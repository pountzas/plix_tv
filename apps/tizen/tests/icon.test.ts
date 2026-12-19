import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'

function pngDimensions(buffer: Buffer): { width: number; height: number } {
  if (buffer.length < 24) {
    throw new Error('truncated PNG')
  }
  const width = buffer.readUInt32BE(16)
  const height = buffer.readUInt32BE(20)
  return { width, height }
}

describe('widget icon', () => {
  test('icon.png is a 117x117 PNG from the Plix mark', () => {
    const bytes = readFileSync(join(import.meta.dirname, '..', 'icon.png'))
    expect(bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true)
    const { width, height } = pngDimensions(bytes)
    expect(width).toBe(117)
    expect(height).toBe(117)
  })
})