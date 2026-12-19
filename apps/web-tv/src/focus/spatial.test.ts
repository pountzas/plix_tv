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

  test('prefers same-row neighbor over closer off-axis tile', () => {
    const grid: FocusRect[] = [
      { id: 'a', x: 100, y: 100, width: 200, height: 80 },
      { id: 'same-row', x: 420, y: 100, width: 200, height: 80 },
      { id: 'off-axis', x: 360, y: 180, width: 200, height: 80 },
    ]
    expect(findNextFocus(grid, 'a', 'right')).toBe('same-row')
  })
})