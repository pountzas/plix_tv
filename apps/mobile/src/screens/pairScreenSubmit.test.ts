import { expect, test } from 'vitest'
import {
  canSubmitPairing,
  pairButtonAccessibilityState,
  pinEntryAccessibilityValue,
  resolveDeviceNameForPairing,
} from './pairScreenSubmit'

test('can submit pairing with empty device name when pin and URL are valid', () => {
  expect(
    canSubmitPairing({
      submitting: false,
      pin: '123456',
      baseUrl: 'http://10.0.2.2:32400',
    }),
  ).toBe(true)
})

test('resolveDeviceNameForPairing falls back to Pixel when blank', () => {
  expect(resolveDeviceNameForPairing('')).toBe('Pixel')
  expect(resolveDeviceNameForPairing('   ')).toBe('Pixel')
  expect(resolveDeviceNameForPairing('My phone')).toBe('My phone')
})

test('pinEntryAccessibilityValue reports digit count', () => {
  expect(pinEntryAccessibilityValue('123')).toEqual({
    text: '3 of 6 digits entered',
  })
  expect(pinEntryAccessibilityValue('123456')).toEqual({
    text: '6 of 6 digits entered',
  })
})

test('pairButtonAccessibilityState mirrors canSubmit', () => {
  expect(pairButtonAccessibilityState(true)).toEqual({ disabled: false })
  expect(pairButtonAccessibilityState(false)).toEqual({ disabled: true })
})