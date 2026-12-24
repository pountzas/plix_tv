import { describe, expect, it, vi } from 'vitest'
import { openOfficialGreekTitle } from './openOfficialGreekTitle'

describe('openOfficialGreekTitle', () => {
  it('opens the url before recording progress', async () => {
    const order: string[] = []
    const result = await openOfficialGreekTitle({
      mediaId: 'gftv:1',
      officialPageUrl: 'https://example.com/watch',
      openUrl: async () => {
        order.push('open')
      },
      recordOpened: async () => {
        order.push('record')
      },
    })
    expect(result).toEqual({ ok: true })
    expect(order).toEqual(['open', 'record'])
  })

  it('returns failure when openUrl rejects and does not record', async () => {
    const recordOpened = vi.fn()
    const result = await openOfficialGreekTitle({
      mediaId: 'gftv:1',
      officialPageUrl: 'https://example.com/watch',
      openUrl: async () => {
        throw new Error('denied')
      },
      recordOpened,
    })
    expect(result.ok).toBe(false)
    expect(recordOpened).not.toHaveBeenCalled()
  })

  it('returns failure when recordOpened rejects after a successful open', async () => {
    const result = await openOfficialGreekTitle({
      mediaId: 'gftv:1',
      officialPageUrl: 'https://example.com/watch',
      openUrl: async () => {},
      recordOpened: async () => {
        throw new Error('offline')
      },
    })
    expect(result).toEqual({
      ok: false,
      url: 'https://example.com/watch',
      message: 'Could not save your progress',
    })
  })
})