import { describe, expect, it, vi } from 'vitest'

describe('vitest unstubGlobals config', () => {
  const originalFetch = globalThis.fetch

  it('stubs fetch for one test', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(globalThis.fetch).toBe(fetchMock)
  })

  it('restores fetch after a test that stubs without vi.unstubAllGlobals()', () => {
    expect(globalThis.fetch).toBe(originalFetch)
  })
})