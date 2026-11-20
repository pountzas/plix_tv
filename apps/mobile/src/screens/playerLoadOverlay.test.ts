import { describe, expect, it } from 'vitest'
import { showPlayerLoadOverlay, type ExpoVideoLoadStatus } from './playerLoadOverlay'

const STATUSES: ExpoVideoLoadStatus[] = ['idle', 'loading', 'readyToPlay', 'error']

describe('showPlayerLoadOverlay', () => {
  it('stays visible while the playback session is being prepared', () => {
    for (const status of STATUSES) {
      expect(showPlayerLoadOverlay(true, status)).toBe(true)
    }
  })

  it('stays visible after session prep until the player is readyToPlay', () => {
    expect(showPlayerLoadOverlay(false, 'idle')).toBe(true)
    expect(showPlayerLoadOverlay(false, 'loading')).toBe(true)
    expect(showPlayerLoadOverlay(false, 'readyToPlay')).toBe(false)
    expect(showPlayerLoadOverlay(false, 'error')).toBe(false)
  })
})