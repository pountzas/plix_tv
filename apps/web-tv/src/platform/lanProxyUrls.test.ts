import { describe, expect, test } from 'vitest'
import {
  isLanHttpsTarget,
  rewriteUrlForLanProxy,
  stripTrailingSlash,
} from './lanProxyUrls'

describe('lanProxyUrls', () => {
  test('stripTrailingSlash removes one slash', () => {
    expect(stripTrailingSlash('https://192.168.1.5:32400/')).toBe(
      'https://192.168.1.5:32400',
    )
  })

  test('isLanHttpsTarget matches upstream origin', () => {
    expect(
      isLanHttpsTarget(
        'https://192.168.1.5:32400/api/movies',
        'https://192.168.1.5:32400',
      ),
    ).toBe(true)
    expect(
      isLanHttpsTarget(
        'http://127.0.0.1:32400/api/movies',
        'https://192.168.1.5:32400',
      ),
    ).toBe(false)
  })

  test('rewriteUrlForLanProxy preserves path and query on loopback', () => {
    expect(
      rewriteUrlForLanProxy(
        'http://127.0.0.1:41234',
        'https://192.168.1.5:32400/api/movies?limit=1',
      ),
    ).toBe('http://127.0.0.1:41234/api/movies?limit=1')
  })
})