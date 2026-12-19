import type { DeviceDto, ServerInfoDto } from '@plix/api'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { detectCapabilities } from '../../capabilities/detect'
import type { PlatformStorage, SecureFetchInit } from '../../platform/types'
import { createSecureApiClient } from '../HomeScreen/createSecureClient'
import { buildSettingsContent } from './buildSettingsContent'
import type { SettingsCategory } from './settingsCategory'
import { formatPlaybackCapabilitiesSummary } from './settingsPlaybackSummary'
import { readPairingDeviceId, clearLocalPairing } from './settingsPairingStorage'
import { unpairFromServer, UnpairServerError } from './settingsUnpair'
import { unpairServerFailureMessage } from './settingsUnpairCopy'

export type UseSettingsScreenInput = {
  serverUrl: string
  token: string
  secureFetch: (init: SecureFetchInit) => Promise<Response>
  storage: PlatformStorage
  appVersion: string
  onUnpaired: () => void
}

export function useSettingsScreen(input: UseSettingsScreenInput) {
  const { serverUrl, token, secureFetch, storage, appVersion, onUnpaired } = input
  const [category, setCategory] = useState<SettingsCategory>('server')
  const [serverInfo, setServerInfo] = useState<ServerInfoDto | null>(null)
  const [ownDevice, setOwnDevice] = useState<DeviceDto | null>(null)
  const [serverReachable, setServerReachable] = useState(false)
  const [unpairBusy, setUnpairBusy] = useState(false)
  const [unpairServerError, setUnpairServerError] = useState(false)
  const [unpairMessage, setUnpairMessage] = useState<string | null>(null)

  const deviceId = useMemo(() => readPairingDeviceId(storage), [storage])

  const client = useMemo(
    () => createSecureApiClient(serverUrl, token, secureFetch),
    [serverUrl, token, secureFetch],
  )

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      let info: ServerInfoDto | null = null
      let reachable = false
      try {
        info = await client.serverInfo()
        reachable = true
      } catch {
        info = null
        reachable = false
      }

      let own: DeviceDto | null = null
      if (reachable) {
        try {
          const devices = await client.listDevices()
          own =
            deviceId.length > 0
              ? devices.find((device) => device.id === deviceId) ?? null
              : null
        } catch {
          own = null
        }
      }

      if (cancelled) {
        return
      }
      setServerInfo(info)
      setServerReachable(reachable)
      setOwnDevice(own)
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [client, deviceId])

  const playbackSummary = useMemo(() => {
    const video = document.createElement('video')
    const caps = detectCapabilities({
      canPlayType: video.canPlayType.bind(video),
    })
    return formatPlaybackCapabilitiesSummary(caps)
  }, [])

  const content = useMemo(
    () =>
      buildSettingsContent({
        serverUrl,
        serverInfo,
        ownDevice,
        appVersion,
        hasToken: token.length > 0,
        serverReachable,
      }),
    [serverUrl, appVersion, token, serverInfo, ownDevice, serverReachable],
  )

  const onUnpair = useCallback(async () => {
    if (deviceId.length === 0) {
      clearLocalPairing(storage)
      onUnpaired()
      return
    }
    setUnpairBusy(true)
    setUnpairServerError(false)
    setUnpairMessage(null)
    try {
      await unpairFromServer({
        deviceId,
        deleteDevice: (id) => client.deleteDevice(id),
        storage,
      })
      onUnpaired()
    } catch (error) {
      if (error instanceof UnpairServerError) {
        setUnpairServerError(true)
        setUnpairMessage(unpairServerFailureMessage(error))
      } else {
        setUnpairServerError(true)
        setUnpairMessage('Could not reach the server.')
      }
    } finally {
      setUnpairBusy(false)
    }
  }, [client, deviceId, onUnpaired, storage])

  const onForgetOnThisTv = useCallback(() => {
    clearLocalPairing(storage)
    onUnpaired()
  }, [onUnpaired, storage])

  return {
    category,
    setCategory,
    content,
    playbackSummary,
    unpairBusy,
    unpairServerError,
    unpairMessage,
    onUnpair,
    onForgetOnThisTv,
    token: input.token,
    deviceId,
    serverInfo,
    ownDevice,
    serverReachable,
  }
}