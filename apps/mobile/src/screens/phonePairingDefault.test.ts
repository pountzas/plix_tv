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

  test('defaults to emulator loopback only on an Android emulator', () => {
    expect(
      resolveInitialPairingBaseUrl({
        isAndroidEmulator: true,
        browsePlixUrl: null,
      }),
    ).toBe(EMULATOR_LOOPBACK_BASE_URL)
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
  test('shows loopback hint on emulators only', () => {
    expect(resolvePairingServerPlaceholder(true)).toBe(EMULATOR_LOOPBACK_BASE_URL)
    expect(resolvePairingServerPlaceholder(false)).toBe('http://192.168.0.1:32400')
  })
})