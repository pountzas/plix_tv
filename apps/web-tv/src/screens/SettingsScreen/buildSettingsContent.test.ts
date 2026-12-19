import { describe, expect, test } from 'vitest'
import { buildSettingsContent } from './buildSettingsContent'

describe('buildSettingsContent', () => {
  test('shows server address, this TV, and token status', () => {
    const content = buildSettingsContent({
      serverUrl: 'https://192.168.1.9:32400',
      serverInfo: {
        name: 'NIKOS-PC',
        version: '0.4.0',
        apiVersion: '0.3.0-slice3',
      },
      ownDevice: { id: 'tv-self', name: 'Living room TV', kind: 'tv' },
      appVersion: '0.1.0',
      hasToken: true,
      serverReachable: true,
    })

    expect(content.serverName).toBe('NIKOS-PC')
    expect(content.serverAddress).toBe('https://192.168.1.9:32400')
    expect(content.serverConnected).toBe(true)
    expect(content.thisTvName).toBe('Living room TV')
    expect(content.thisTvKind).toBe('tv')
    expect(content.tokenStatus).toBe('Saved on this TV')
    expect(content.tokenValueVisible).toBe(false)
    expect(content.appVersion).toBe('0.1.0')
    expect(content.apiVersion).toBe('0.3.0-slice3')
  })

  test('stays connected when own device is missing from list', () => {
    const content = buildSettingsContent({
      serverUrl: 'https://192.168.1.9:32400',
      serverInfo: {
        name: 'NIKOS-PC',
        version: '0.4.0',
        apiVersion: '0.3.0-slice3',
      },
      ownDevice: null,
      appVersion: '0.1.0',
      hasToken: true,
      serverReachable: true,
    })

    expect(content.serverConnected).toBe(true)
    expect(content.thisTvName).toBe('This TV')
    expect(content.thisTvKind).toBe('tv')
  })

  test('marks disconnected when server is unreachable', () => {
    const content = buildSettingsContent({
      serverUrl: 'https://192.168.1.9:32400',
      serverInfo: null,
      ownDevice: null,
      appVersion: '0.1.0',
      hasToken: true,
      serverReachable: false,
    })

    expect(content.serverConnected).toBe(false)
    expect(content.serverName).toBe('Unknown')
    expect(content.tokenStatus).toBe('Saved on this TV')
  })

  test('never exposes token value', () => {
    const content = buildSettingsContent({
      serverUrl: 'https://192.168.1.9:32400',
      serverInfo: null,
      ownDevice: null,
      appVersion: '0.1.0',
      hasToken: true,
      serverReachable: false,
    })
    expect(content.tokenValueVisible).toBe(false)
  })
})