import { describe, expect, test } from 'vitest'
import { mapKeyCode, TIZEN_MANDATORY_KEY_CODES } from './remoteKeys'

describe('remote key map', () => {
  test('Tizen arrows and enter', () => {
    expect(mapKeyCode('tizen', 37)).toEqual({ action: 'left' })
    expect(mapKeyCode('tizen', 38)).toEqual({ action: 'up' })
    expect(mapKeyCode('tizen', 39)).toEqual({ action: 'right' })
    expect(mapKeyCode('tizen', 40)).toEqual({ action: 'down' })
    expect(mapKeyCode('tizen', 13)).toEqual({ action: 'enter' })
  })

  test('Tizen back and media keys', () => {
    expect(mapKeyCode('tizen', 10009)).toEqual({ action: 'back' })
    expect(mapKeyCode('tizen', 415)).toEqual({ action: 'play' })
    expect(mapKeyCode('tizen', 10252)).toEqual({ action: 'playPause' })
  })

  test('webOS back uses 461', () => {
    expect(mapKeyCode('webos', 461)).toEqual({ action: 'back' })
    expect(mapKeyCode('webos', 415)).toEqual({ action: 'play' })
  })

  test('digits 0-9 on both platforms', () => {
    expect(mapKeyCode('tizen', 48)).toEqual({ action: 'digit', digit: 0 })
    expect(mapKeyCode('webos', 57)).toEqual({ action: 'digit', digit: 9 })
  })

  test('mandatory Tizen keys are documented', () => {
    expect(TIZEN_MANDATORY_KEY_CODES).toContain(10009)
    expect(TIZEN_MANDATORY_KEY_CODES).toContain(37)
  })
})