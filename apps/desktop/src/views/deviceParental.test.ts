import { describe, expect, it } from 'vitest'
import {
  devicePegiAccessLabel,
  pegiFromSelectValue,
  pegiLimitOptionLabel,
  pegiSelectValue,
} from './deviceParental'

describe('deviceParental', () => {
  it('pegiLimitOptionLabel', () => {
    expect(pegiLimitOptionLabel(null)).toBe('No limit')
    expect(pegiLimitOptionLabel(16)).toBe('16')
  })

  it('devicePegiAccessLabel for admin and capped devices', () => {
    expect(devicePegiAccessLabel(true, 12)).toBe('Admin, no limit')
    expect(devicePegiAccessLabel(false, null)).toBe('No limit')
    expect(devicePegiAccessLabel(false, 16)).toBe('16')
  })

  it('pegi select round-trip', () => {
    expect(pegiSelectValue(12)).toBe('12')
    expect(pegiSelectValue(null)).toBe('none')
    expect(pegiFromSelectValue('none')).toBeNull()
    expect(pegiFromSelectValue('18')).toBe(18)
  })
})