import { describe, expect, test } from 'vitest'
import { buildHttpsServerBaseUrl, serverCardLabel } from './serverAddress'

describe('serverAddress', () => {
  test('builds https URL with default port 32400', () => {
    expect(buildHttpsServerBaseUrl('192.168.1.5')).toBe('https://192.168.1.5:32400')
    expect(buildHttpsServerBaseUrl('192.168.1.5:32400')).toBe('https://192.168.1.5:32400')
  })

  test('rejects empty and invalid hosts', () => {
    expect(buildHttpsServerBaseUrl('')).toBeNull()
    expect(buildHttpsServerBaseUrl('not a host')).toBeNull()
    expect(buildHttpsServerBaseUrl('http://192.168.1.5')).toBeNull()
  })

  test('accepts explicit https scheme', () => {
    expect(buildHttpsServerBaseUrl('https://plix-box:32400')).toBe('https://plix-box:32400')
  })

  test('preserves explicit https port 443', () => {
    expect(buildHttpsServerBaseUrl('https://192.168.1.5:443')).toBe('https://192.168.1.5:443')
  })

  test('serverCardLabel prefers discovered name', () => {
    expect(serverCardLabel('https://192.168.1.5:32400', 'Nik PC')).toBe('Nik PC')
    expect(serverCardLabel('https://192.168.1.5:32400', null)).toBe('192.168.1.5')
  })
})