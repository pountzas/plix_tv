import { describe, expect, test } from 'vitest'
import { buildPosterFetchUrl, moviePosterRequest } from './moviePosterRequest'

describe('moviePosterRequest', () => {
  test('is null when poster url or token is missing', () => {
    expect(moviePosterRequest(null, 'http://10.0.2.2:32400', 'secret')).toBeNull()
    expect(moviePosterRequest('   ', 'http://10.0.2.2:32400', 'secret')).toBeNull()
    expect(moviePosterRequest('/images/m1', 'http://10.0.2.2:32400', '')).toBeNull()
  })

  test('uses bearer when poster url is present', () => {
    const poster = moviePosterRequest('/images/m1', 'http://10.0.2.2:32400/', 'secret')
    expect(poster).toEqual({
      url: 'http://10.0.2.2:32400/images/m1',
      authorization: 'Bearer secret',
    })
  })

  test('buildPosterFetchUrl percent-encodes image ids with colons or spaces', () => {
    expect(
      buildPosterFetchUrl('/images/movie:abc def', 'https://192.168.1.5:32400'),
    ).toBe('https://192.168.1.5:32400/images/movie%3Aabc%20def')
    expect(buildPosterFetchUrl('images/show%3A1', 'https://host')).toBe(
      'https://host/images/show%3A1',
    )
  })
})