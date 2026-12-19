import { describe, expect, test } from 'vitest'
import {
  appendPinDigit,
  clearPinEntry,
  createPinEntryState,
  pinBackspace,
  pinCanSubmit,
  pinIsComplete,
} from './pinEntryState'

describe('pinEntryState', () => {
  test('appendDigit adds up to six digits', () => {
    let state = createPinEntryState()
    for (const digit of '123456') {
      state = appendPinDigit(state, digit)
    }
    expect(state.digits).toBe('123456')
    state = appendPinDigit(state, '7')
    expect(state.digits).toBe('123456')
  })

  test('appendDigit ignores non-digits', () => {
    const state = appendPinDigit(appendPinDigit(createPinEntryState(), 'a'), '5')
    expect(state.digits).toBe('5')
  })

  test('backspace removes last digit', () => {
    const state = pinBackspace(appendPinDigit(appendPinDigit(createPinEntryState(), '1'), '2'))
    expect(state.digits).toBe('1')
  })

  test('backspace on empty is a no-op', () => {
    expect(pinBackspace(createPinEntryState()).digits).toBe('')
  })

  test('isComplete and canSubmit only at six digits', () => {
    expect(pinIsComplete(createPinEntryState())).toBe(false)
    expect(pinCanSubmit(createPinEntryState())).toBe(false)
    let state = createPinEntryState()
    for (const digit of '12345') {
      state = appendPinDigit(state, digit)
    }
    expect(pinCanSubmit(state)).toBe(false)
    state = appendPinDigit(state, '6')
    expect(pinIsComplete(state)).toBe(true)
    expect(pinCanSubmit(state)).toBe(true)
  })

  test('clear resets digits', () => {
    const state = clearPinEntry(appendPinDigit(createPinEntryState(), '9'))
    expect(state.digits).toBe('')
    expect(pinCanSubmit(state)).toBe(false)
  })
})