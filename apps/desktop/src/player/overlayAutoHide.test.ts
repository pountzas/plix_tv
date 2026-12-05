import { describe, expect, it } from 'vitest'
import { overlayShouldShow, PLAYER_OVERLAY_HIDE_MS } from './overlayAutoHide'

describe('overlayShouldShow', () => {
  it('stays visible inside the hide window', () => {
    expect(overlayShouldShow(1_000, 2_000, PLAYER_OVERLAY_HIDE_MS)).toBe(true)
  })

  it('hides after inactivity', () => {
    expect(overlayShouldShow(0, PLAYER_OVERLAY_HIDE_MS + 1, PLAYER_OVERLAY_HIDE_MS)).toBe(
      false,
    )
  })
})