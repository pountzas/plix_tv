import { describe, expect, it } from 'vitest'
import type { MediaVersionDto } from '../api/types'
import {
  formatVersionsSectionTitle,
  pickDefaultMovieVersionId,
  resolvePickedVersionId,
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

  it('resolvePickedVersionId returns null when pick is for another movie', () => {
    expect(
      resolvePickedVersionId(
        { movieId: 'other', versionId: 'file-1080' },
        'movie-heat',
        [hd],
      ),
    ).toBeNull()
  })

  it('resolvePickedVersionId returns null when picked version was removed', () => {
    expect(
      resolvePickedVersionId(
        { movieId: 'movie-heat', versionId: 'file-removed' },
        'movie-heat',
        [uhd],
      ),
    ).toBeNull()
  })

  it('resolvePickedVersionId returns version id when still present', () => {
    expect(
      resolvePickedVersionId(
        { movieId: 'movie-heat', versionId: 'file-1080' },
        'movie-heat',
        [uhd, hd],
      ),
    ).toBe('file-1080')
  })
})