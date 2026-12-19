import { describe, expect, test } from 'vitest'
import { homeNavigationResult } from './appNavigation'

describe('appNavigation', () => {
  test('maps show and movie targets to detail routes', () => {
    expect(homeNavigationResult({ kind: 'showDetail', showId: 's1' })).toEqual({
      type: 'route',
      route: { screen: 'showDetail', showId: 's1' },
    })
    expect(homeNavigationResult({ kind: 'playMovie', movieId: 'm1' })).toEqual({
      type: 'route',
      route: { screen: 'movieDetail', movieId: 'm1' },
    })
  })

  test('ignores settings and sends continue watching to playback stub', () => {
    expect(homeNavigationResult({ kind: 'settings' })).toEqual({ type: 'ignore' })
    expect(
      homeNavigationResult({
        kind: 'resumeContinue',
        mediaId: 'ep-1',
        mediaKind: 'episode',
      }),
    ).toEqual({
      type: 'playback',
      mediaId: 'ep-1',
      mediaKind: 'episode',
    })
  })
})