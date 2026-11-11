import { expect, test } from 'vitest'
import { pickTv } from './pickTv'

test('pickTv returns the first paired TV', () => {
  const tv = pickTv([
    { id: 'phone-1', name: 'Pixel', kind: 'phone' },
    { id: 'tv-1', name: 'Living room', kind: 'tv' },
    { id: 'tv-2', name: 'Bedroom', kind: 'tv' },
  ])
  expect(tv?.id).toBe('tv-1')
})

test('pickTv is undefined when no TV is paired', () => {
  expect(pickTv([{ id: 'phone-1', name: 'Pixel', kind: 'phone' }])).toBeUndefined()
})
