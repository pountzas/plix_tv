import { expect, test } from 'vitest'
import type { DeviceDto } from '../api/types'
import { buildPhoneSettingsContent } from './settingsContent'

const serverInfo = {
  name: 'NIKOS-PC',
  version: '0.1.0',
  apiVersion: '0.3.0-slice3',
}

const ownPhone: DeviceDto = {
  id: 'phone-1',
  name: 'Pixel 8',
  kind: 'phone',
}

test('buildPhoneSettingsContent shows connected server and secure token status', () => {
  const content = buildPhoneSettingsContent({
    serverUrl: 'https://192.168.1.9:32400',
    serverInfo,
    ownDevice: ownPhone,
    appVersion: '1.0.0',
    hasToken: true,
    serverReachable: true,
  })
  expect(content.serverName).toBe('NIKOS-PC')
  expect(content.serverStatusLine).toBe('NIKOS-PC · Connected')
  expect(content.tokenStatus).toBe('Saved securely')
  expect(content.tokenValueVisible).toBe(false)
  expect(content.serverAddress).toBe('https://192.168.1.9:32400')
  expect(content.thisPhoneName).toBe('Pixel 8')
  expect(content.qualityLabel).toBe('Original')
})

test('buildPhoneSettingsContent never exposes token value in any field', () => {
  const content = buildPhoneSettingsContent({
    serverUrl: 'https://192.168.1.9:32400',
    serverInfo,
    ownDevice: ownPhone,
    appVersion: '1.0.0',
    hasToken: true,
    serverReachable: true,
  })
  const serialized = JSON.stringify(content)
  expect(serialized).not.toContain('secret')
  expect(serialized).not.toMatch(/Bearer /)
  expect(content.tokenValueVisible).toBe(false)
})

test('buildPhoneSettingsContent marks unreachable when health failed', () => {
  const content = buildPhoneSettingsContent({
    serverUrl: 'https://192.168.1.9:32400',
    serverInfo: null,
    ownDevice: null,
    appVersion: '1.0.0',
    hasToken: true,
    serverReachable: false,
  })
  expect(content.serverStatusLine).toContain('Unreachable')
  expect(content.serverConnected).toBe(false)
})