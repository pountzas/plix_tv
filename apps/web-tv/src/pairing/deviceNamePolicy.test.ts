import { describe, expect, test } from 'vitest'
import { resolveOnCancel, resolveOnConfirm, suggestedDeviceName } from './deviceNamePolicy'

describe('deviceNamePolicy', () => {
  test('suggestedName prefers system device name', () => {
    expect(suggestedDeviceName('Bedroom TV')).toBe('Bedroom TV')
  })

  test('suggestedName uses Living room TV when system name missing', () => {
    expect(suggestedDeviceName(null)).toBe('Living room TV')
    expect(suggestedDeviceName('   ')).toBe('Living room TV')
  })

  test('resolveOnConfirm uses trimmed entry', () => {
    expect(resolveOnConfirm('  Office TV  ', 'Living room TV')).toBe('Office TV')
  })

  test('resolveOnConfirm falls back to suggestion when blank', () => {
    expect(resolveOnConfirm('   ', 'Living room TV')).toBe('Living room TV')
  })

  test('resolveOnCancel uses system name when present', () => {
    expect(resolveOnCancel('SHIELD', 'a1b2')).toBe('SHIELD')
  })

  test('resolveOnCancel generates Plix TV suffix when system name missing', () => {
    expect(resolveOnCancel(null, 'a1b2')).toBe('Plix TV a1b2')
  })
})