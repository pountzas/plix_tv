import { describe, expect, it } from 'vitest'
import {
  deviceKindLabel,
  formatDeviceLastSeen,
  formatHealthLine,
  formatLocalAddress,
  formatPinExpiry,
  serverSummaryLine,
} from './serverDevicesCopy'

describe('serverDevicesCopy', () => {
  it('formatLocalAddress strips scheme', () => {
    expect(formatLocalAddress('http://127.0.0.1:32400')).toBe(
      '127.0.0.1:32400',
    )
  })

  it('formatHealthLine shows ok when healthy', () => {
    expect(formatHealthLine(true)).toBe('GET /health · ok')
    expect(formatHealthLine(false)).toBe('GET /health · unavailable')
  })

  it('serverSummaryLine includes running state', () => {
    expect(
      serverSummaryLine(
        { name: 'NIKOS-PC', version: '0.4.0', apiVersion: '0.3.0-slice3' },
        true,
      ),
    ).toBe('NIKOS-PC · v0.4.0 · SQLite · Running')
  })

  it('deviceKindLabel', () => {
    expect(deviceKindLabel('phone')).toBe('Phone')
    expect(deviceKindLabel('tv')).toBe('TV')
    expect(deviceKindLabel('desktop')).toBe('Desktop')
  })

  it('formatDeviceLastSeen for recent activity', () => {
    const now = Date.parse('2026-10-05T12:00:30Z')
    const lastSeen = Date.parse('2026-10-05T12:00:00Z')
    expect(formatDeviceLastSeen(lastSeen, now)).toBe('last seen just now')
  })

  it('formatPinExpiry', () => {
    const now = Date.parse('2026-10-05T12:00:00Z')
    expect(formatPinExpiry('2026-10-05T12:05:00Z', now)).toBe('Expires 12:05')
  })
})