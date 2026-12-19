import { describe, expect, test } from 'vitest'
import { buildMediaProgressBody, buildSessionPositionBody } from './progressReport'

describe('progressReport', () => {
  test('buildMediaProgressBody includes duration when known', () => {
    expect(buildMediaProgressBody({ positionMs: 1000 })).toBe(
      JSON.stringify({ positionMs: 1000 }),
    )
    expect(buildMediaProgressBody({ positionMs: 1000, durationMs: 60_000 })).toBe(
      JSON.stringify({ positionMs: 1000, durationMs: 60_000 }),
    )
  })

  test('buildSessionPositionBody', () => {
    expect(buildSessionPositionBody(42)).toBe(JSON.stringify({ positionMs: 42 }))
  })
})