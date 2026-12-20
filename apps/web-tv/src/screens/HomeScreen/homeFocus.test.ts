import type { ContinueWatchingItemDto, MovieDto, ShowDto } from '@plix/api'
import { describe, expect, test } from 'vitest'
import {
  focusIdForContinueItem,
  focusIdForMovie,
  focusIdForShow,
  initialHomePosterFocusId,
} from './homeFocus'

const movie = (id: string): MovieDto => ({
  id,
  title: id,
  year: null,
  libraryId: 'lib',
})

const show = (id: string): ShowDto => ({
  id,
  title: id,
  libraryId: 'lib',
})

const cw = (mediaId: string): ContinueWatchingItemDto => ({
  mediaId,
  mediaKind: 'movie',
  title: mediaId,
  progressMode: 'position',
  positionMs: 0,
  posterUrl: null,
})

describe('homeFocus', () => {
  test('initial focus prefers continue watching then movies then shows', () => {
    expect(initialHomePosterFocusId('home', [], [], [])).toBeNull()
    expect(
      initialHomePosterFocusId('home', [], [movie('m1')], [show('s1')]),
    ).toBe(focusIdForMovie('m1'))
    expect(
      initialHomePosterFocusId(
        'home',
        [cw('c1')],
        [movie('m1')],
        [show('s1')],
      ),
    ).toBe(focusIdForContinueItem('c1'))
  })

  test('movies tab focuses first movie in grid', () => {
    expect(initialHomePosterFocusId('movies', [], [movie('m1'), movie('m2')], [])).toBe(
      focusIdForMovie('m1'),
    )
  })

  test('tv shows tab focuses first show in grid', () => {
    expect(
      initialHomePosterFocusId('tvShows', [], [], [show('s1'), show('s2')]),
    ).toBe(focusIdForShow('s1'))
  })
})