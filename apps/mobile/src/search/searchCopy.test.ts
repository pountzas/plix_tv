import { expect, test } from 'vitest'
import {
  kindTagLabel,
  movieSearchSubtitle,
  noMatchesMessage,
  showSearchSubtitle,
} from './searchCopy'

test('noMatchesMessage quotes the query like the Paper empty state', () => {
  expect(noMatchesMessage('heat 2')).toBe("No matches for 'heat 2'")
})

test('movieSearchSubtitle includes year and Movies label', () => {
  expect(movieSearchSubtitle(2016)).toBe('2016 · Movies')
  expect(movieSearchSubtitle(null)).toBe('Movies')
})

test('showSearchSubtitle lists seasons and episodes when known', () => {
  expect(showSearchSubtitle(3, 28)).toBe('3 seasons · 28 episodes')
  expect(showSearchSubtitle(undefined, undefined)).toBe('TV Shows')
})

test('kindTagLabel matches design tags', () => {
  expect(kindTagLabel('movie')).toBe('Movie')
  expect(kindTagLabel('show')).toBe('Show')
})