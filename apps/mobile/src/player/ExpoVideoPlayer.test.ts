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

  it('load sends Authorization bearer headers when authToken is set', async () => {
    const player = {
      currentTime: 0,
      replaceAsync: vi.fn(async () => {}),
      play: vi.fn(),
    }

    const mediaPlayer = createExpoVideoPlayer(player, { authToken: 'pair-token' })
    await mediaPlayer.load('http://lan/stream/1')

    expect(player.replaceAsync).toHaveBeenCalledWith({
      uri: 'http://lan/stream/1',
      headers: { Authorization: 'Bearer pair-token' },
    })
    expect(player.play).toHaveBeenCalledOnce()
  })
})
