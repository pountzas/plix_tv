import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { PHONE_PAIRING_DEFAULT_BASE_URL } from './phonePairingDefault'

const screenSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'PairScreen.tsx'),
  'utf8',
)

test('phone pairing defaults to the emulator host on port 32400', () => {
  expect(PHONE_PAIRING_DEFAULT_BASE_URL).toBe('http://10.0.2.2:32400')
  expect(PHONE_PAIRING_DEFAULT_BASE_URL).not.toContain(':8787')
})

test('the pair screen starts from the phone pairing default', () => {
  expect(screenSource).toContain('useState(PHONE_PAIRING_DEFAULT_BASE_URL)')
  expect(screenSource).not.toContain('8787')
})
