import { expect, test } from 'vitest'
import {
  adminStatusLabel,
  canEditPegiOnDevice,
  deviceShowsPegiLimit,
  viewerIsAdmin,
} from './deviceParental'

const devices = [
  { id: 'admin-phone', isAdmin: true },
  { id: 'kid-phone', isAdmin: false },
  { id: 'tv', isAdmin: false },
]

test('viewerIsAdmin is true only for the matching admin device', () => {
  expect(viewerIsAdmin(devices, 'admin-phone')).toBe(true)
  expect(viewerIsAdmin(devices, 'kid-phone')).toBe(false)
})

test('admin phone can set a kid to 16 via edit permission on non-admin rows', () => {
  const kid = devices[1]
  expect(canEditPegiOnDevice(true, kid)).toBe(true)
})

test('kid phone cannot change its own limit or anyone else\'s', () => {
  expect(canEditPegiOnDevice(false, devices[1])).toBe(false)
  expect(canEditPegiOnDevice(false, devices[0])).toBe(false)
})

test('admin phone cannot cap another admin device', () => {
  expect(canEditPegiOnDevice(true, devices[0])).toBe(false)
})

test('admin badge labels match design', () => {
  expect(adminStatusLabel(true)).toBe('Admin')
  expect(adminStatusLabel(false)).toBe('Not admin')
})

test('PEGI row hidden on admin devices', () => {
  expect(deviceShowsPegiLimit({ isAdmin: true })).toBe(false)
  expect(deviceShowsPegiLimit({ isAdmin: false })).toBe(true)
})