import { describe, expect, test } from 'vitest'
import {
  progressApiPath,
  showDetailApiPath,
  showEpisodesApiPath,
} from './showDetailApi'

describe('showDetailApi paths', () => {
  const showId = 'tmdb:123:Name With Space'
  const mediaId = 'library:1:My Episode Title'

  test('encodeURIComponent uses percent twenty for spaces', () => {
    const path = showDetailApiPath(showId)
    expect(path).toContain('%20')
    expect(path).not.toContain('+')
    expect(path).toBe('/api/shows/tmdb%3A123%3AName%20With%20Space')
  })

  test('episode list path encodes colons and spaces', () => {
    expect(showEpisodesApiPath(showId)).toBe(
      '/api/shows/tmdb%3A123%3AName%20With%20Space/episodes',
    )
  })

  test('progress path encodes media ids', () => {
    expect(progressApiPath(mediaId)).toBe(
      '/api/progress/library%3A1%3AMy%20Episode%20Title',
    )
  })
})