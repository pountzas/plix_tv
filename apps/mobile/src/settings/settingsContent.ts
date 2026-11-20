import type { DeviceDto, ServerInfoDto } from '../api/types'

export type PhoneSettingsContent = {
  serverName: string
  serverStatusLine: string
  serverConnected: boolean
  serverAddress: string
  thisPhoneName: string
  tokenStatus: string
  tokenValueVisible: boolean
  qualityLabel: string
  appVersion: string
  apiVersion: string
}

export function buildPhoneSettingsContent(input: {
  serverUrl: string
  serverInfo: ServerInfoDto | null
  ownDevice: DeviceDto | null
  appVersion: string
  hasToken: boolean
  serverReachable: boolean
}): PhoneSettingsContent {
  const connected = input.serverReachable && input.serverInfo !== null
  const serverName = input.serverInfo?.name ?? 'Unknown'
  const statusWord = connected ? 'Connected' : 'Unreachable'
  const serverStatusLine =
    input.serverInfo !== null
      ? `${input.serverInfo.name} · ${statusWord}`
      : `${serverName} · ${statusWord}`
  const tokenStatus = input.hasToken ? 'Saved securely' : 'Not saved'
  return {
    serverName,
    serverStatusLine,
    serverConnected: connected,
    serverAddress: input.serverUrl,
    thisPhoneName: input.ownDevice?.name ?? 'This phone',
    tokenStatus,
    tokenValueVisible: false,
    qualityLabel: 'Original',
    appVersion: input.appVersion,
    apiVersion: input.serverInfo?.apiVersion ?? '—',
  }
}