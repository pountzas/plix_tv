import { expect, test } from 'vitest'
import { resolveOpenShowId } from './libraryOpenShow'

test('resolveOpenShowId applies navigation show id when provided', () => {
  expect(resolveOpenShowId('show-bear', null)).toBe('show-bear')
  expect(resolveOpenShowId(undefined, 'show-open')).toBe('show-open')
})