import { expect, test } from 'vitest'
import {
  AGE_LIMIT_LABEL,
  DEVICES_SCREEN_SUBTITLE,
  devicesAdminFootnote,
  pairAnotherDeviceInstructions,
} from './devicesScreenCopy'

test('devices screen subtitle matches Paper 09 Devices', () => {
  expect(DEVICES_SCREEN_SUBTITLE).toBe('Everything paired with your Plix server')
})

test('age limit label matches Paper frame', () => {
  expect(AGE_LIMIT_LABEL).toBe('Age limit')
})

test('pair another device copy mentions PC PIN and TV QR setup', () => {
  expect(pairAnotherDeviceInstructions).toMatch(/Server & devices/i)
  expect(pairAnotherDeviceInstructions).toMatch(/6-digit PIN/i)
  expect(pairAnotherDeviceInstructions).toMatch(/scan the QR on the TV/i)
})

test('admin footnote explains PC admin and phone limits', () => {
  expect(devicesAdminFootnote(true)).toMatch(/changed on the PC/i)
  expect(devicesAdminFootnote(true)).toMatch(/admin on this phone/i)
  expect(devicesAdminFootnote(false)).not.toMatch(/admin on this phone/i)
})