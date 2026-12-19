import { describe, expect, test } from 'vitest'
import { findNextFocus, type FocusRect } from './spatial'

const layout: FocusRect[] = [
  { id: 'a', x: 100, y: 100, width: 200, height: 80 },
  { id: 'b', x: 400, y: 100, width: 200, height: 80 },
  { id: 'c', x: 100, y: 300, width: 200, height: 80 },
]

describe('spatial focus', () => {
  test('moves right to nearest neighbor', () => {
    expect(findNextFocus(layout, 'a', 'right')).toBe('b')
  })

  test('moves down to nearest neighbor', () => {
    expect(findNextFocus(layout, 'a', 'down')).toBe('c')
  })

  test('returns null when no candidate in direction', () => {
    expect(findNextFocus(layout, 'b', 'right')).toBeNull()
  })
})