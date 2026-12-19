import { describe, expect, test } from 'vitest'
import { PAIRING_PIN_REJECTED_MESSAGE, PairingPinRejectedError } from './pairingErrors'

describe('pairingErrors', () => {
  test('401 copy explains wrong or expired PIN', () => {
    const error = new PairingPinRejectedError()
    expect(error.message).toBe(PAIRING_PIN_REJECTED_MESSAGE)
    expect(PAIRING_PIN_REJECTED_MESSAGE).toMatch(/PIN/i)
  })
})