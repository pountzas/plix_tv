import { expect, test } from 'vitest'
import { tabBarPaddingBottom } from './tabBarInsets'

test('tabBarPaddingBottom respects home indicator inset', () => {
  expect(tabBarPaddingBottom(34)).toBe(34)
})

test('tabBarPaddingBottom never goes below spacing.sm', () => {
  expect(tabBarPaddingBottom(0)).toBe(8)
  expect(tabBarPaddingBottom(4)).toBe(8)
})