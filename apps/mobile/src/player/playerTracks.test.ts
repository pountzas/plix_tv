import { describe, expect, it } from 'vitest'
import {
  audioTrackMatchesLanguage,
  formatAudioPickerLabel,
  formatAudioTrackButton,
  formatSubtitleTrackButton,
  pickPreferredAudioTrack,
  pickPreferredSubtitleTrack,
  type PlayerAudioTrack,
  type PlayerSubtitleTrack,
} from './playerTracks'

const enTrack: PlayerAudioTrack = {
  id: 'a1',
  language: 'en',
  label: 'English',
  name: 'English 5.1',
}
const elTrack: PlayerAudioTrack = {
  id: 'a2',
  language: 'ell',
  label: 'Greek',
  name: 'Greek stereo',
}

describe('formatAudioTrackButton', () => {
  it('shows Off when no track is selected', () => {
    expect(formatAudioTrackButton(null)).toBe('Audio · —')
  })

  it('shows language and surround hint from the track name', () => {
    expect(formatAudioTrackButton(enTrack)).toBe('Audio · EN 5.1')
  })
})

describe('formatSubtitleTrackButton', () => {
  it('shows Off when subtitles are disabled', () => {
    expect(formatSubtitleTrackButton(null)).toBe('Subs · Off')
  })

  it('shows language when a subtitle track is active', () => {
    const sub: PlayerSubtitleTrack = { id: 's1', language: 'en', label: 'English' }
    expect(formatSubtitleTrackButton(sub)).toBe('Subs · EN')
  })
})

describe('audioTrackMatchesLanguage', () => {
  it('matches ISO 639-1 and 639-2 codes', () => {
    expect(audioTrackMatchesLanguage(enTrack, 'en')).toBe(true)
    expect(audioTrackMatchesLanguage(elTrack, 'el')).toBe(true)
    expect(audioTrackMatchesLanguage(elTrack, 'ell')).toBe(true)
  })

  it('matches English by name when preference uses the word English', () => {
    expect(audioTrackMatchesLanguage(enTrack, 'English')).toBe(true)
  })
})

describe('pickPreferredAudioTrack', () => {
  it('picks the track matching the preferred language', () => {
    const picked = pickPreferredAudioTrack([elTrack, enTrack], 'en')
    expect(picked?.id).toBe('a1')
  })

  it('falls back to the default track when no language matches', () => {
    const tracks = [
      { ...elTrack, isDefault: true },
      { ...enTrack, isDefault: false },
    ]
    const picked = pickPreferredAudioTrack(tracks, 'de')
    expect(picked?.id).toBe('a2')
  })
})

describe('pickPreferredSubtitleTrack', () => {
  const subs: PlayerSubtitleTrack[] = [
    { id: 's1', language: 'en', label: 'English' },
    { id: 's2', language: 'ell', label: 'Greek' },
  ]

  it('returns null when preference is off', () => {
    expect(pickPreferredSubtitleTrack(subs, 'off', 'en')).toBeNull()
  })

  it('returns a matching track when preference is a language code', () => {
    const picked = pickPreferredSubtitleTrack(subs, 'en', 'en')
    expect(picked?.id).toBe('s1')
  })
})

describe('formatAudioPickerLabel', () => {
  it('includes the display name and selection marker', () => {
    expect(formatAudioPickerLabel(enTrack, enTrack)).toContain('English 5.1')
    expect(formatAudioPickerLabel(enTrack, elTrack)).not.toContain('✓')
    expect(formatAudioPickerLabel(enTrack, enTrack)).toContain('✓')
  })
})