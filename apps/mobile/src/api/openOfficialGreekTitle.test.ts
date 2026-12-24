import { describe, expect, it, vi } from 'vitest'
import { openOfficialGreekTitle } from './openOfficialGreekTitle'

describe('openOfficialGreekTitle', () => {
  it('returns failure when openUrl rejects', async () => {
    const recordOpened = vi.fn()
    const result = await openOfficialGreekTitle({
      mediaId: 'gftv:1',
      officialPageUrl: 'https://example.com/watch',
      openUrl: () => Promise.reject(new Error('cannot open')),
      recordOpened,
    })
    expect(result.ok).toBe(false)
    expect(recordOpened).not.toHaveBeenCalled()
  })

  it('returns failure when recordOpened rejects', async () => {
    const result = await openOfficialGreekTitle({
      mediaId: 'gftv:1',
      officialPageUrl: 'https://example.com/watch',
      openUrl: () => Promise.resolve(true),
      recordOpened: async () => {
        throw new Error('put failed')
      },
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toBe('Could not save your progress')
    }
  })
})