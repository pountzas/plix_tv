import { describe, expect, it, vi } from 'vitest'
import { createExpoVideoPlayer } from './ExpoVideoPlayer'

describe('createExpoVideoPlayer', () => {
  it('load replaces source and plays; getPositionMs uses currentTime seconds', async () => {
    const player = {
      currentTime: 1.5,
      replaceAsync: vi.fn(async () => {}),
      play: vi.fn(),
    }

    const mediaPlayer = createExpoVideoPlayer(player)
    await mediaPlayer.load('http://server/stream.mp4')

    expect(player.replaceAsync).toHaveBeenCalledWith('http://server/stream.mp4')
    expect(player.play).toHaveBeenCalledOnce()
    expect(mediaPlayer.getPositionMs()).toBe(1500)
  })
})
