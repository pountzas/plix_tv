import { expect, test } from 'vitest'
import { pairAnotherDeviceInstructions } from './devicesScreenCopy'

test('pair another device copy says the TV enters the PIN shown in desktop Plix', () => {
  expect(pairAnotherDeviceInstructions).toMatch(/enter the PIN shown in the Plix desktop app/i)
  expect(pairAnotherDeviceInstructions).not.toMatch(/PIN shown on that device/i)
})