import { expect, test } from 'vitest'
import { pickTv } from './pickTv'

test('pickTv returns the first TV when that id is selected', () => {
  const tv = pickTv(
    [
      { id: 'phone-1', name: 'Pixel', kind: 'phone' },
      { id: 'tv-1', name: 'Living room', kind: 'tv' },
      { id: 'tv-2', name: 'Bedroom', kind: 'tv' },
    ],
    'tv-1',
  )
  expect(tv?.id).toBe('tv-1')
})

test('pickTv auto-selects the only paired TV', () => {
  const tv = pickTv(
    [
      { id: 'phone-1', name: 'Pixel', kind: 'phone' },
      { id: 'tv-1', name: 'Living room', kind: 'tv' },
    ],
    'missing-tv',
  )
  expect(tv?.id).toBe('tv-1')
})

test('pickTv is undefined when several TVs have no selection', () => {
  expect(
    pickTv([
      { id: 'phone-1', name: 'Pixel', kind: 'phone' },
      { id: 'tv-1', name: 'Living room', kind: 'tv' },
      { id: 'tv-2', name: 'Bedroom', kind: 'tv' },
    ]),
  ).toBeUndefined()
})

test('pickTv uses an explicit id when it is not the first TV', () => {
  const tv = pickTv(
    [
      { id: 'phone-1', name: 'Pixel', kind: 'phone' },
      { id: 'tv-1', name: 'Living room', kind: 'tv' },
      { id: 'tv-2', name: 'Bedroom', kind: 'tv' },
    ],
    'tv-2',
  )
  expect(tv?.id).toBe('tv-2')
})

test('pickTv is undefined when no TV is paired', () => {
  expect(pickTv([{ id: 'phone-1', name: 'Pixel', kind: 'phone' }])).toBeUndefined()
})
