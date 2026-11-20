import { expect, test } from 'vitest'
import {
  isLikelyNetworkError,
  libraryEmptyCopy,
  libraryLoadingCopy,
  libraryOfflineCopy,
} from './libraryState'

test('libraryLoadingCopy matches design', () => {
  expect(libraryLoadingCopy()).toBe('Loading movies…')
})

test('libraryEmptyCopy describes an empty catalog', () => {
  const copy = libraryEmptyCopy()
  expect(copy.title).toMatch(/no movies/i)
  expect(copy.body.length).toBeGreaterThan(10)
})

test('libraryOfflineCopy names the server and lists connectivity checks', () => {
  const copy = libraryOfflineCopy('NIKOS-PC')
  expect(copy.title).toContain('NIKOS-PC')
  expect(copy.body).toMatch(/same Wi-Fi/i)
  expect(copy.actionLabel).toBe('Retry')
})

test('isLikelyNetworkError recognizes common fetch failures', () => {
  expect(isLikelyNetworkError(new TypeError('Network request failed'))).toBe(true)
  expect(isLikelyNetworkError(new Error('fetch failed: timeout'))).toBe(true)
  expect(isLikelyNetworkError(new Error('listMovies failed: 500'))).toBe(false)
})