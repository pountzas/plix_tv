import { describe, expect, it } from 'vitest'
import { invokeErrorMessage } from './invokeErrorMessage'

describe('invokeErrorMessage', () => {
  it('returns a non-empty string rejection as-is', () => {
    expect(invokeErrorMessage('cannot save LAN preference', 'fallback')).toBe(
      'cannot save LAN preference',
    )
  })

  it('uses fallback for an empty string rejection', () => {
    expect(invokeErrorMessage('', 'fallback')).toBe('fallback')
  })

  it('returns Error message when rejection is an Error', () => {
    expect(invokeErrorMessage(new Error('x'), 'fallback')).toBe('x')
  })

  it('uses fallback when rejection is undefined', () => {
    expect(invokeErrorMessage(undefined, 'fallback')).toBe('fallback')
  })
})