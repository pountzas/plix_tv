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

test('pairedDeviceRows exposes admin badge and PEGI display for non-admin devices', () => {
  const devices = [
    { id: 'admin', name: 'Admin phone', kind: 'phone' as const, isAdmin: true, maxPegi: null },
    {
      id: 'kid',
      name: 'Kid phone',
      kind: 'phone' as const,
      isAdmin: false,
      maxPegi: 16,
    },
  ] as DeviceDto[]
  const rows = pairedDeviceRows(devices, 'admin', true)
  expect(rows.find((row) => row.id === 'admin')).toMatchObject({
    adminStatusLabel: 'Admin',
    pegiLimitVisible: false,
  })
  expect(rows.find((row) => row.id === 'kid')).toMatchObject({
    adminStatusLabel: 'Not admin',
    pegiLimitVisible: true,
    pegiLimitLabel: 'PEGI 16',
    pegiLimitEditable: true,
  })
})

test('pairedDeviceRows makes PEGI read-only when viewer is not admin', () => {
  const devices = [
    { id: 'kid', name: 'Kid', kind: 'phone' as const, isAdmin: false, maxPegi: 12 },
  ] as DeviceDto[]
  const rows = pairedDeviceRows(devices, 'kid', false)
  expect(rows[0]?.pegiLimitEditable).toBe(false)
})