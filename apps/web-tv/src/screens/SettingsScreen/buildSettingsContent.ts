import type { DeviceDto, ServerInfoDto } from '@plix/api'

export type SettingsContent = {
  serverName: string
  serverHeadline: string
  serverConnected: boolean
  serverAddress: string
  thisTvName: string
  thisTvKind: string
  tokenStatus: string
  tokenValueVisible: boolean
  appVersion: string
  apiVersion: string
}

export function buildSettingsContent(input: {
  serverUrl: string
  serverInfo: ServerInfoDto | null
  ownDevice: DeviceDto | null
  appVersion: string
  hasToken: boolean
  serverReachable: boolean
}): SettingsContent {
  const connected = input.serverReachable && input.serverInfo != null
  const serverName = input.serverInfo?.name ?? 'Unknown'
  const headline =
    input.serverInfo != null
      ? `${input.serverInfo.name} · Plix TV desktop · media server · ${connected ? 'Connected' : 'Unreachable'}`
      : `${serverName} · Plix TV desktop · media server · Unreachable`
  const tokenStatus = input.hasToken ? 'Saved on this TV' : 'Not saved'

  return {
    serverName,
    serverHeadline: headline,
    serverConnected: connected,
    serverAddress: input.serverUrl,
    thisTvName: input.ownDevice?.name ?? 'This TV',
    thisTvKind: input.ownDevice?.kind ?? 'tv',
    tokenStatus,
    tokenValueVisible: false,
    appVersion: input.appVersion,
    apiVersion: input.serverInfo?.apiVersion ?? '—',
  }
}