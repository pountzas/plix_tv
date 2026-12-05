import { describe, expect, it } from 'vitest'
import { formatPlayerTitleLine } from './playbackMeta'

describe('formatPlayerTitleLine', () => {
  it('joins title, year, mode, and resolution', () => {
    expect(
      formatPlayerTitleLine({
        title: 'Heat',
        year: 1995,
        mode: 'direct_play',
        videoHeight: 1080,
      }),
    ).toBe('Heat · 1995 · Direct play · 1080p')
  })
})