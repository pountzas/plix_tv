import { describe, expect, it, vi } from 'vitest'
import { applyPlaybackTrackPreferences } from './applyPlaybackTrackPreferences'
import { FakePlayer } from './FakePlayer'
import type { PlayerAudioTrack, PlayerSubtitleTrack } from './playerTracks'

const audioTracks: PlayerAudioTrack[] = [
  { id: 'a-en', language: 'en', label: 'English', name: 'English 5.1' },
  { id: 'a-el', language: 'ell', label: 'Greek', name: 'Greek' },
]
const subtitleTracks: PlayerSubtitleTrack[] = [
  { id: 's-en', language: 'en', label: 'English' },
]

describe('applyPlaybackTrackPreferences', () => {
  it('selects preferred audio and keeps subtitles off by default', () => {
    const player = new FakePlayer()
    player.availableAudioTracks = [...audioTracks]
    player.availableSubtitleTracks = [...subtitleTracks]

    applyPlaybackTrackPreferences(player, {
      subtitleMode: 'off',
      audioLanguage: 'en',
    })

    expect(player.getSelectedAudioTrack()?.id).toBe('a-en')
    expect(player.getSelectedSubtitleTrack()).toBeNull()
  })

  it('does nothing when tracks are not available yet', () => {
    const player = new FakePlayer()
    const setAudio = vi.spyOn(player, 'setAudioTrack')

    applyPlaybackTrackPreferences(player, {
      subtitleMode: 'off',
      audioLanguage: 'en',
    })

    expect(setAudio).not.toHaveBeenCalled()
  })
})