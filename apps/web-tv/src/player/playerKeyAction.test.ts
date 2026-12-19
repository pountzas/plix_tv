import { describe, expect, test } from 'vitest'
import { playerKeyAction } from './playerKeyAction'

describe('playerKeyAction', () => {
  test('maps remote keys to overlay actions', () => {
    expect(playerKeyAction({ action: 'enter' })).toBe('showOverlay')
    expect(playerKeyAction({ action: 'up' })).toBe('showOverlay')
    expect(playerKeyAction({ action: 'left' })).toBe('seekBack')
    expect(playerKeyAction({ action: 'rewind' })).toBe('seekBack')
    expect(playerKeyAction({ action: 'right' })).toBe('seekForward')
    expect(playerKeyAction({ action: 'fastForward' })).toBe('seekForward')
    expect(playerKeyAction({ action: 'playPause' })).toBe('togglePlayPause')
    expect(playerKeyAction({ action: 'play' })).toBe('play')
    expect(playerKeyAction({ action: 'pause' })).toBe('pause')
    expect(playerKeyAction({ action: 'stop' })).toBe('stop')
    expect(playerKeyAction({ action: 'back' })).toBeNull()
  })
})