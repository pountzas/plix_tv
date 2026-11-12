import { expect, test } from 'vitest'
import { PHONE_PAIRING_DEFAULT_BASE_URL } from './phonePairingDefault'

test('phone pairing defaults to the emulator host on port 32400', () => {
  expect(PHONE_PAIRING_DEFAULT_BASE_URL).toBe('http://10.0.2.2:32400')
  expect(PHONE_PAIRING_DEFAULT_BASE_URL).not.toContain(':8787')
})
