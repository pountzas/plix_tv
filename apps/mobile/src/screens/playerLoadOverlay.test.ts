import { describe, expect, it } from 'vitest'
import {
  PLAYER_LOAD_TIMEOUT_MS,
  isPlayerLoadTimedOut,
  showPlayerLoadOverlay,
  type ExpoVideoLoadStatus,
} from './playerLoadOverlay'

const STATUSES: ExpoVideoLoadStatus[] = ['idle', 'loading', 'readyToPlay', 'error']

describe('isPlayerLoadTimedOut', () => {
  it('is false until the timeout elapses while the overlay would still show', () => {
    expect(isPlayerLoadTimedOut(false, 'loading', PLAYER_LOAD_TIMEOUT_MS - 1)).toBe(false)
    expect(isPlayerLoadTimedOut(false, 'loading', PLAYER_LOAD_TIMEOUT_MS)).toBe(true)
  })

  it('is false once the player is ready or errored', () => {
    expect(isPlayerLoadTimedOut(false, 'readyToPlay', PLAYER_LOAD_TIMEOUT_MS)).toBe(false)
    expect(isPlayerLoadTimedOut(false, 'error', PLAYER_LOAD_TIMEOUT_MS)).toBe(false)
  })
})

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