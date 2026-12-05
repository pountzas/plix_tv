import { describe, expect, it } from 'vitest'
import {
  formatDesktopAboutVersion,
  tmdbConfiguredLabel,
} from './settingsCopy'

describe('settingsCopy', () => {
  it('formatDesktopAboutVersion_matches_paper_app_row', () => {
    expect(formatDesktopAboutVersion('0.1.0', '0.1.0-slice1')).toBe(
      'Plix TV desktop 0.1.0 · API 0.1.0-slice1',
    )
  })

  it('tmdbConfiguredLabel_never_exposes_the_key', () => {
    expect(tmdbConfiguredLabel(true)).toBe('Configured')
    expect(tmdbConfiguredLabel(false)).toBe('Not configured')
  })
})