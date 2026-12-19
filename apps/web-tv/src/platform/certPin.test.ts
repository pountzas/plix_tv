import { describe, expect, test } from 'vitest'
import {
  assertCertPinMatch,
  certPinsMatch,
  decideStoredCertPin,
  normalizeCertSha256,
} from './certPin'

const PIN_A = 'a'.repeat(64)
const PIN_B = 'b'.repeat(64)

describe('normalizeCertSha256', () => {
  test('accepts lowercase 64-hex and trims', () => {
    expect(normalizeCertSha256(`  ${PIN_A.toUpperCase()}  `)).toBe(PIN_A)
  })

  test('rejects invalid hex', () => {
    expect(() => normalizeCertSha256('not-a-pin')).toThrow(/invalid certSha256/)
    expect(() => normalizeCertSha256('abc')).toThrow(/invalid certSha256/)
  })
})

describe('certPinsMatch', () => {
  test('compares case-insensitively', () => {
    expect(certPinsMatch(PIN_A, PIN_A.toUpperCase())).toBe(true)
    expect(certPinsMatch(PIN_A, PIN_B)).toBe(false)
  })
})

describe('assertCertPinMatch', () => {
  test('throws on mismatch', () => {
    expect(() => {
      assertCertPinMatch(PIN_A, PIN_B)
    }).toThrow(/pin mismatch/)
  })
})

describe('decideStoredCertPin', () => {
  test('TOFU accepts peer when nothing stored', () => {
    expect(decideStoredCertPin(null, PIN_A, { trustOnFirstUse: true })).toEqual({
      ok: true,
      pin: PIN_A,
    })
  })

  test('refuses peer when pin required and nothing stored', () => {
    expect(decideStoredCertPin(null, PIN_A, { trustOnFirstUse: false })).toEqual({
      ok: false,
      reason: 'pin_required',
    })
  })

  test('refuses mismatch against stored pin', () => {
    expect(
      decideStoredCertPin(PIN_A, PIN_B, { trustOnFirstUse: false }),
    ).toEqual({ ok: false, reason: 'mismatch' })
  })

  test('accepts matching stored pin', () => {
    expect(
      decideStoredCertPin(PIN_A, PIN_A, { trustOnFirstUse: false }),
    ).toEqual({ ok: true, pin: PIN_A })
  })
})