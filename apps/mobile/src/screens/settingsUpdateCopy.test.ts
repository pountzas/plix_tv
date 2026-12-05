import { expect, test } from 'vitest'
import {
  aboutUpdateRows,
  formatShortUpdateId,
  formatUpdateBundleLabel,
  SETTINGS_UPDATE_NEEDS_APK_MESSAGE,
  SETTINGS_UPDATE_READY_LABEL,
  SETTINGS_UPDATE_UP_TO_DATE_LABEL,
} from './settingsUpdateCopy'

test('formatShortUpdateId uses the first eight characters', () => {
  expect(formatShortUpdateId('abcdef12-3456-7890-abcd-ef0123456789')).toBe('abcdef12')
  expect(formatShortUpdateId(undefined)).toBe('—')
})

test('formatUpdateBundleLabel distinguishes embedded and downloaded bundles', () => {
  expect(formatUpdateBundleLabel(true)).toBe('Embedded')
  expect(formatUpdateBundleLabel(false)).toBe('Downloaded')
  expect(formatUpdateBundleLabel(undefined)).toBe('—')
})

test('aboutUpdateRows maps currently running metadata for About', () => {
  expect(
    aboutUpdateRows({
      channel: 'production',
      runtimeVersion: 'runtime-fp',
      updateId: '11111111-2222-3333-4444-555555555555',
      isEmbeddedLaunch: false,
    }),
  ).toEqual({
    runtimeVersion: 'runtime-fp',
    channel: 'production',
    updateId: '11111111',
    bundle: 'Downloaded',
  })
})

test('aboutUpdateRows uses placeholders when updates are disabled', () => {
  expect(aboutUpdateRows(null)).toEqual({
    runtimeVersion: '—',
    channel: '—',
    updateId: '—',
    bundle: '—',
  })
})

test('settings update status copy matches acceptance strings', () => {
  expect(SETTINGS_UPDATE_UP_TO_DATE_LABEL).toBe('Up to date')
  expect(SETTINGS_UPDATE_READY_LABEL).toBe('Update ready — Restart to apply')
  expect(SETTINGS_UPDATE_NEEDS_APK_MESSAGE).toMatch(/GitHub Release/i)
})