import { describe, expect, test } from 'vitest'
import type { MediaVersionDto, PlaybackModeDto } from '../api/types'
import {
  formatVersionPlayHint,
  pickDefaultVersionId,
  shouldShowVersionPicker,
  titleVersionPickerIntro,
} from './mediaVersions'

const versions: MediaVersionDto[] = [
  {
    id: 'file-4k',
    label: '2160p · 4K HDR10',
    height: 2160,
    edition: null,
    fileName: 'Heat.2160p.mkv',
  },
  {
    id: 'file-1080',
    label: '1080p · Full HD',
    height: 1080,
    edition: null,
    fileName: 'Heat (1995).mkv',
  },
]

describe('mediaVersions', () => {
  test('shouldShowVersionPicker is true only for multiple files', () => {
    expect(shouldShowVersionPicker([])).toBe(false)
    expect(shouldShowVersionPicker([versions[1] ?? versions[0]])).toBe(false)
    expect(shouldShowVersionPicker(versions)).toBe(true)
  })

  test('pickDefaultVersionId prefers highest direct_play height', () => {
    const modes = new Map<string, PlaybackModeDto>([
      ['file-4k', 'transcode'],
      ['file-1080', 'direct_play'],
    ])
    expect(pickDefaultVersionId(versions, modes)).toBe('file-1080')
  })

  test('pickDefaultVersionId falls back to tallest when nothing direct plays', () => {
    const modes = new Map<string, PlaybackModeDto>([
      ['file-4k', 'transcode'],
      ['file-1080', 'transcode'],
    ])
    expect(pickDefaultVersionId(versions, modes)).toBe('file-4k')
  })

  test('titleVersionPickerIntro matches Paper copy', () => {
    expect(titleVersionPickerIntro('Heat', 2)).toBe(
      'Heat has 2 files. Plix picks the highest resolution this phone can direct-play.',
    )
  })

  test('formatVersionPlayHint maps direct_play and conversion', () => {
    expect(formatVersionPlayHint('direct_play')).toBe('Plays directly on this phone')
    expect(formatVersionPlayHint('transcode')).toBe(
      'Needs conversion on this phone (later)',
    )
  })
})