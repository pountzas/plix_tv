import { describe, expect, it } from 'vitest'
import { libraryMoviesHeading } from './libraryCopy'

describe('libraryCopy', () => {
  it('libraryMoviesHeading formats count and optional library path', () => {
    expect(libraryMoviesHeading(undefined, 0)).toBe('Movies · 0 movies')
    expect(libraryMoviesHeading(undefined, 1)).toBe('Movies · 1 movie')
    expect(
      libraryMoviesHeading(
        {
          id: 'lib-films',
          name: 'Films',
          kind: 'movies',
          path: 'C:\\Media\\Movies',
          hidden: false,
        },
        128,
      ),
    ).toBe('Movies · 128 movies · Films · C:\\Media\\Movies')
  })
})