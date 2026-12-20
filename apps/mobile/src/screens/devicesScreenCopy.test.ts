import { expect, test } from 'vitest'
import { pairAnotherDeviceInstructions } from './devicesScreenCopy'

test('pair another device copy says the TV enters the PIN shown in desktop Plix', () => {
  expect(pairAnotherDeviceInstructions).toMatch(/scan the QR on the TV/i)
  expect(pairAnotherDeviceInstructions).toMatch(/desktop PIN/i)
})