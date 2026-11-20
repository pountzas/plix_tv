import { describe, expect, it } from 'vitest'
import {
  audioTrackPickerOptions,
  findAudioTrackByKey,
  playerTrackButtonLabels,
  SUBTITLE_OFF_KEY,
  subtitleTrackPickerOptions,
} from './playerTrackPickers'

const audio = { id: 'a1', language: 'en', label: 'English', name: 'English 5.1' }
const sub = { id: 's1', language: 'en', label: 'English' }

describe('playerTrackPickers', () => {
  it('builds audio and subtitle picker options with Off first for subtitles', () => {
    const audioOptions = audioTrackPickerOptions([audio], audio)
    expect(audioOptions[0]?.label).toContain('✓')
    const subtitleOptions = subtitleTrackPickerOptions([sub], null)
    expect(subtitleOptions[0]?.key).toBe(SUBTITLE_OFF_KEY)
    expect(subtitleOptions[0]?.label).toContain('✓ Off')
  })

  it('resolves track selection by key', () => {
    expect(findAudioTrackByKey([audio], 'a1')).toEqual(audio)
  })

  it('formats player control button labels', () => {
    expect(playerTrackButtonLabels(audio, null)).toEqual({
      audio: 'Audio · EN 5.1',
      subtitle: 'Subs · Off',
    })
  })
})