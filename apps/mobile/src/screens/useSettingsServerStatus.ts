import { useCallback, useEffect, useState } from 'react'
import type { HealthProbeResult, PlixClient, ServerInfoDto } from '../api/types'
import { checkServerConnection } from './settingsConnection'

export function useSettingsServerStatus(client: PlixClient | null) {
  const [serverInfo, setServerInfo] = useState<ServerInfoDto | null>(null)
  const [serverConnected, setServerConnected] = useState(false)
  const [connectionLine, setConnectionLine] = useState<string | null>(null)
  const [checkBusy, setCheckBusy] = useState(false)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [healthSnapshot, setHealthSnapshot] = useState<HealthProbeResult | undefined>(
    undefined,
  )

  useEffect(() => {
    if (client === null) {
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const health = await client.probeServerHealth()
        if (cancelled) {
          return
        }
        setHealthSnapshot(health)
        setServerConnected(health.online)
        if (health.online) {
          const info = await client.getServerInfo()
          if (!cancelled) {
            setServerInfo(info)
          }
        }
      } catch {
        if (!cancelled) {
          setServerConnected(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [client])

  const runConnectionCheck = useCallback(async () => {
    if (client === null) {
      return
    }
    setCheckBusy(true)
    setCheckError(null)
    setConnectionLine(null)
    try {
      const result = await checkServerConnection(client)
      setHealthSnapshot(result.health)
      if (result.healthLine) {
        setConnectionLine(result.healthLine)
      }
      if (result.ok) {
        setServerConnected(true)
        setServerInfo(result.serverInfo)
        setCheckError(null)
      } else {
        setServerConnected(false)
        setCheckError(result.message)
      }
    } catch {
      setHealthSnapshot({ online: false, latencyMs: null })
      setServerConnected(false)
      setCheckError('Could not reach the server (health check failed).')
    } finally {
      setCheckBusy(false)
    }
  }, [client])

  return {
    serverInfo,
    serverConnected,
    connectionLine,
    checkBusy,
    checkError,
    healthSnapshot,
    runConnectionCheck,
  }
}