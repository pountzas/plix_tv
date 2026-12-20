import { expect, test } from 'vitest'
import { formatPegiLimitLabel } from './devicePegi'

test('formatPegiLimitLabel shows No limit when unset', () => {
  expect(formatPegiLimitLabel(null)).toBe('No limit')
  expect(formatPegiLimitLabel(undefined)).toBe('No limit')
})

test('formatPegiLimitLabel prefixes PEGI for rated limits', () => {
  expect(formatPegiLimitLabel(16)).toBe('PEGI 16')
  expect(formatPegiLimitLabel(3)).toBe('PEGI 3')
})
