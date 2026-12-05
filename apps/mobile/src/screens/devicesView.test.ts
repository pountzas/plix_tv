import { expect, test } from 'vitest'
import type { DeviceDto } from '../api/types'
import { deviceKindLabel, pairedDeviceRows } from './devicesView'

test('deviceKindLabel maps phone, tv, and desktop', () => {
  expect(deviceKindLabel('phone')).toBe('Phone')
  expect(deviceKindLabel('tv')).toBe('Android TV app')
  expect(deviceKindLabel('desktop')).toBe('Desktop')
})

test('pairedDeviceRows marks only the matching device as this device', () => {
  const devices: DeviceDto[] = [
    { id: 'phone-1', name: 'Pixel 8', kind: 'phone' },
    { id: 'tv-1', name: 'Living room', kind: 'tv' },
    { id: 'desk-1', name: 'NIKOS-PC', kind: 'desktop' },
  ]
  const rows = pairedDeviceRows(devices, 'phone-1')
  expect(rows.map((row) => ({ id: row.id, isThisDevice: row.isThisDevice }))).toEqual([
    { id: 'phone-1', isThisDevice: true },
    { id: 'tv-1', isThisDevice: false },
    { id: 'desk-1', isThisDevice: false },
  ])
})

test('pairedDeviceRows includes kind labels on each row', () => {
  const devices: DeviceDto[] = [
    { id: 'phone-1', name: 'Pixel 8', kind: 'phone' },
    { id: 'tv-1', name: 'Living room', kind: 'tv' },
  ]
  const rows = pairedDeviceRows(devices, 'tv-1')
  expect(rows[0]?.kindLabel).toBe('Phone')
  expect(rows[1]?.kindLabel).toBe('Android TV app')
  expect(rows[1]?.isThisDevice).toBe(true)
})