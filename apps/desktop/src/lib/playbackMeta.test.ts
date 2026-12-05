import { describe, expect, it } from 'vitest'
import { formatVideoResolutionLabel } from './playbackMeta'

describe('formatVideoResolutionLabel', () => {
  it('maps common heights', () => {
    expect(formatVideoResolutionLabel(1080)).toBe('1080p')
    expect(formatVideoResolutionLabel(720)).toBe('720p')
    expect(formatVideoResolutionLabel(null)).toBeNull()
  })
})