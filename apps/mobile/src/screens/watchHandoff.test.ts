import { describe, expect, it, vi } from 'vitest'
import { openWatchHandoff, urlFromWatchHandoff, watchHandoffPrompt } from './watchHandoff'

describe('urlFromWatchHandoff', () => {
  it('returns https URLs for link-style handoffs', () => {
    expect(urlFromWatchHandoff({ kind: 'titleLink', url: 'https://www.netflix.com/title/1' })).toBe(
      'https://www.netflix.com/title/1',
    )
    expect(
      urlFromWatchHandoff({
        kind: 'tmdbWatchUrl',
        url: 'https://www.themoviedb.org/movie/949-watch?locale=GR',
      }),
    ).toContain('themoviedb.org')
  })

  it('returns null for unavailable handoffs', () => {
    expect(urlFromWatchHandoff({ kind: 'unavailable' })).toBeNull()
  })
})

describe('openWatchHandoff', () => {
  it('opens the resolver URL for Netflix on phone', async () => {
    const openUrl = vi.fn(async () => true)
    const onPrompt = vi.fn()
    await openWatchHandoff({
      providerId: 8,
      providerName: 'Netflix',
      tmdbWatchUrl: 'https://www.themoviedb.org/movie/949-watch?locale=GR',
      openUrl,
      onPrompt,
    })
    expect(openUrl).toHaveBeenCalledWith('https://www.themoviedb.org/movie/949-watch?locale=GR')
    expect(onPrompt).not.toHaveBeenCalled()
  })

  it('prompts when openUrl returns false', async () => {
    const openUrl = vi.fn(async () => false)
    const onPrompt = vi.fn()
    await openWatchHandoff({
      providerId: 8,
      providerName: 'Netflix',
      tmdbWatchUrl: 'https://www.themoviedb.org/movie/949-watch?locale=GR',
      openUrl,
      onPrompt,
    })
    expect(onPrompt).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Netflix',
        message: expect.stringContaining('Could not open'),
      }),
    )
  })

  it('prompts for unknown provider ids', async () => {
    const onPrompt = vi.fn()
    await openWatchHandoff({
      providerId: 999_999,
      providerName: 'Unknown',
      openUrl: async () => true,
      onPrompt,
    })
    expect(onPrompt).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('not available') }),
      undefined,
    )
  })
})

describe('watchHandoffPrompt', () => {
  it('describes not installed with a website action', () => {
    const prompt = watchHandoffPrompt('Disney+', {
      kind: 'notInstalled',
      homepage: 'https://www.disneyplus.com',
      packageName: 'com.disney.disneyplus',
    })
    expect(prompt?.openHomepageLabel).toBe('Open website')
  })
})