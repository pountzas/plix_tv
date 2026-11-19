import { expect, test } from 'vitest'
import { PAIR_SCREEN_COPY } from './pairScreenCopy'

test('pair screen copy matches Paper 01 Pair device', () => {
  expect(PAIR_SCREEN_COPY.title).toBe('Pair with Plix')
  expect(PAIR_SCREEN_COPY.pairButton).toBe('Pair this phone')
  expect(PAIR_SCREEN_COPY.deviceKindCaption).toBe('Phone')
  expect(PAIR_SCREEN_COPY.pinExpiryHint).toBe(
    'PIN expires on the PC after a few minutes.',
  )
})