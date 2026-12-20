import { describe, expect, it } from 'vitest'
import type { MediaVersionDto } from '../api/types'
import {
  formatVersionsSectionTitle,
  pickDefaultMovieVersionId,
  shouldShowMovieVersionsPicker,
} from './movieVersions'

const uhd: MediaVersionDto = {
  id: 'file-2160',
  label: '2160p',
  height: 2160,
  edition: null,
  fileName: 'Heat (1995) 2160p.mkv',
}

const hd: MediaVersionDto = {
  id: 'file-1080',
  label: '1080p',
  height: 1080,
  edition: null,
  fileName: 'Heat (1995) 1080p.mkv',
}

describe('movieVersions', () => {
  it('shouldShowMovieVersionsPicker is false for zero or one version', () => {
    expect(shouldShowMovieVersionsPicker([])).toBe(false)
    expect(shouldShowMovieVersionsPicker([hd])).toBe(false)
  })

  it('shouldShowMovieVersionsPicker is true for two or more versions', () => {
    expect(shouldShowMovieVersionsPicker([uhd, hd])).toBe(true)
  })

  it('pickDefaultMovieVersionId chooses the tallest height', () => {
    expect(pickDefaultMovieVersionId([hd, uhd])).toBe('file-2160')
    expect(pickDefaultMovieVersionId([uhd, hd])).toBe('file-2160')
  })

  it('formatVersionsSectionTitle pluralizes file count', () => {
    expect(formatVersionsSectionTitle(2)).toBe('Versions · 2 files')
  })
})