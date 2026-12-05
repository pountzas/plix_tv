import { describe, expect, test } from 'vitest'
import {
  EMULATOR_LOOPBACK_BASE_URL,
  resolveInitialPairingBaseUrl,
  resolvePairingServerPlaceholder,
} from './phonePairingDefault'

describe('resolveInitialPairingBaseUrl', () => {
  test('uses mDNS browse result on a real device when present', () => {
    expect(
      resolveInitialPairingBaseUrl({
        isAndroidEmulator: false,
        browsePlixUrl: 'http://192.168.1.9:32400',
      }),
    ).toBe('http://192.168.1.9:32400')
  })

  test('returns empty on a real device when discovery has no server', () => {
    expect(
      resolveInitialPairingBaseUrl({
        isAndroidEmulator: false,
        browsePlixUrl: null,
      }),
    ).toBe('')
  })

  test('defaults to emulator loopback only on a debug Android emulator', () => {
    expect(
      resolveInitialPairingBaseUrl({
        isAndroidEmulator: true,
        browsePlixUrl: null,
        isDev: true,
      }),
    ).toBe(EMULATOR_LOOPBACK_BASE_URL)
  })

  test('returns empty on a release Android emulator when discovery has no server', () => {
    expect(
      resolveInitialPairingBaseUrl({
        isAndroidEmulator: true,
        browsePlixUrl: null,
        isDev: false,
      }),
    ).toBe('')
  })

  test('prefers discovery over emulator loopback on an emulator', () => {
    expect(
      resolveInitialPairingBaseUrl({
        isAndroidEmulator: true,
        browsePlixUrl: 'http://192.168.1.20:32400',
      }),
    ).toBe('http://192.168.1.20:32400')
  })
})

describe('resolvePairingServerPlaceholder', () => {
  test('shows loopback hint on debug emulators only', () => {
    expect(resolvePairingServerPlaceholder(true, true)).toBe(EMULATOR_LOOPBACK_BASE_URL)
    expect(resolvePairingServerPlaceholder(true, false)).toBe('http://192.168.0.1:32400')
    expect(resolvePairingServerPlaceholder(false, true)).toBe('http://192.168.0.1:32400')
  })
})