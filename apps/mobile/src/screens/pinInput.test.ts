import { expect, test } from 'vitest'
import {
  PIN_LENGTH,
  isPinSubmitReady,
  normalizePinInput,
  pinBoxDigits,
} from './pinInput'

test('PIN_LENGTH is 6', () => {
  expect(PIN_LENGTH).toBe(6)
})

test('normalizePinInput keeps digits only and caps at six', () => {
  expect(normalizePinInput('12a34b56c78')).toBe('123456')
  expect(normalizePinInput(' 1 2 3 ')).toBe('123')
  expect(normalizePinInput('')).toBe('')
})

test('normalizePinInput accepts spaced paste as a full PIN', () => {
  expect(normalizePinInput('123 456')).toBe('123456')
  expect(normalizePinInput('123-456')).toBe('123456')
})

test('isPinSubmitReady is true only for a full six-digit PIN', () => {
  expect(isPinSubmitReady('12345')).toBe(false)
  expect(isPinSubmitReady('123456')).toBe(true)
  expect(isPinSubmitReady('1234567')).toBe(false)
})

test('pinBoxDigits always returns six slots', () => {
  expect(pinBoxDigits('42')).toEqual(['4', '2', '', '', '', ''])
  expect(pinBoxDigits('123456')).toEqual(['1', '2', '3', '4', '5', '6'])
  expect(pinBoxDigits('12ab')).toEqual(['1', '2', '', '', '', ''])
})