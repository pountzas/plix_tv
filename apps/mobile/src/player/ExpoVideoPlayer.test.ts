import { describe, expect, it, vi } from 'vitest'
import { createExpoVideoPlayer } from './ExpoVideoPlayer'

describe('createExpoVideoPlayer', () => {
  it('load replaces source and plays; getPositionMs uses currentTime seconds', async () => {
    const player = {
      currentTime: 1.5,
      duration: 120,
      playing: true,
      replaceAsync: vi.fn(async () => {}),
      play: vi.fn(),
      pause: vi.fn(),
    }

    const mediaPlayer = createExpoVideoPlayer(player)
    await mediaPlayer.load('http://server/stream.mp4')

    expect(player.replaceAsync).toHaveBeenCalledWith('http://server/stream.mp4')
    expect(player.play).toHaveBeenCalledOnce()
    expect(mediaPlayer.getPositionMs()).toBe(1500)
  })

  it('seekToMs writes seconds to currentTime', () => {
    const player = {
      currentTime: 0,
      duration: 90,
      playing: false,
      replaceAsync: vi.fn(async () => {}),
      play: vi.fn(),
      pause: vi.fn(),
    }
    const mediaPlayer = createExpoVideoPlayer(player)
    mediaPlayer.seekToMs(2500)
    expect(player.currentTime).toBe(2.5)
  })

  it('load sends Authorization bearer headers when authToken is set', async () => {
    const player = {
      currentTime: 0,
      duration: 0,
      playing: false,
      replaceAsync: vi.fn(async () => {}),
      play: vi.fn(),
      pause: vi.fn(),
    }

    const mediaPlayer = createExpoVideoPlayer(player, { authToken: 'pair-token' })
    await mediaPlayer.load('http://lan/stream/1')

    expect(player.replaceAsync).toHaveBeenCalledWith({
      uri: 'http://lan/stream/1',
      headers: { Authorization: 'Bearer pair-token' },
    })
    expect(player.play).toHaveBeenCalledOnce()
  })

  it('maps expo audio and subtitle tracks through the adapter', async () => {
    const audioTrack = { id: 'a1', language: 'en', label: 'English', name: 'English 5.1' }
    const subtitleTrack = { id: 's1', language: 'en', label: 'English' }
    const player = {
      currentTime: 0,
      duration: 10,
      playing: false,
      replaceAsync: vi.fn(async () => {}),
      play: vi.fn(),
      pause: vi.fn(),
      availableAudioTracks: [audioTrack],
      availableSubtitleTracks: [subtitleTrack],
      audioTrack,
      subtitleTrack: null,
      addListener: vi.fn(() => ({ remove: vi.fn() })),
    }

    const mediaPlayer = createExpoVideoPlayer(player)
    expect(mediaPlayer.getAvailableAudioTracks()).toEqual([audioTrack])
    expect(mediaPlayer.getAvailableSubtitleTracks()).toEqual([subtitleTrack])
    expect(mediaPlayer.getSelectedAudioTrack()).toEqual(audioTrack)
    expect(mediaPlayer.getSelectedSubtitleTrack()).toBeNull()

    mediaPlayer.setSubtitleTrack(subtitleTrack)
    expect(player.subtitleTrack).toStrictEqual(subtitleTrack)
    mediaPlayer.setSubtitleTrack(null)
    expect(player.subtitleTrack).toBeNull()
  })
})
