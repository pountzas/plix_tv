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
  const [category, setCategory] = useState<SettingsCategory>('server')
  const [serverInfo, setServerInfo] = useState<ServerInfoDto | null>(null)
  const [ownDevice, setOwnDevice] = useState<DeviceDto | null>(null)
  const [serverReachable, setServerReachable] = useState(false)
  const [unpairBusy, setUnpairBusy] = useState(false)
  const [unpairServerError, setUnpairServerError] = useState(false)
  const [unpairMessage, setUnpairMessage] = useState<string | null>(null)

  const deviceId = useMemo(
    () => readPairingDeviceId(input.storage),
    [input.storage],
  )

  const client = useMemo(
    () =>
      createSecureApiClient(input.serverUrl, input.token, input.secureFetch),
    [input.serverUrl, input.token, input.secureFetch],
  )

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const [info, devices] = await Promise.all([
          client.serverInfo(),
          client.listDevices(),
        ])
        if (cancelled) {
          return
        }
        setServerInfo(info)
        setServerReachable(true)
        const own =
          deviceId.length > 0
            ? devices.find((device) => device.id === deviceId) ?? null
            : null
        setOwnDevice(own)
      } catch {
        if (!cancelled) {
          setServerInfo(null)
          setServerReachable(false)
          setOwnDevice(null)
        }
      }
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
        serverUrl: input.serverUrl,
        serverInfo,
        ownDevice,
        appVersion: input.appVersion,
        hasToken: input.token.length > 0,
        serverReachable,
      }),
    [
      input.serverUrl,
      input.appVersion,
      input.token,
      serverInfo,
      ownDevice,
      serverReachable,
    ],
  )

  const onUnpair = useCallback(async () => {
    if (deviceId.length === 0) {
      clearLocalPairing(input.storage)
      input.onUnpaired()
      return
    }
    setUnpairBusy(true)
    setUnpairServerError(false)
    setUnpairMessage(null)
    try {
      await unpairFromServer({
        deviceId,
        deleteDevice: (id) => client.deleteDevice(id),
        storage: input.storage,
      })
      input.onUnpaired()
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
  }, [client, deviceId, input.onUnpaired, input.storage])

  const onForgetOnThisTv = useCallback(() => {
    clearLocalPairing(input.storage)
    input.onUnpaired()
  }, [input])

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