import { buildTvSetupQrPayload, encodeQrPairingPayload } from '@plix/api'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ClientCapabilities } from '@plix/api'
import type { PlixPlatform } from '../../platform/types'
import type { TvPairListenHost } from '../../platform/tvPairListenHost'
import { pairWithServer } from '../pairWithServer'
import { randomTvPairSecret } from './tvQrSecrets'

const TV_PAIR_TTL_MS = 5 * 60 * 1000

export type TvQrPairingState = {
  mode: 'qr' | 'manual'
  qrAvailable: boolean
  qrPayload: string | null
  busy: boolean
  error: string | null
  switchToManual: () => void
}

type UseTvQrPairingOptions = {
  platform: PlixPlatform
  tvPairListen: TvPairListenHost | undefined
  deviceName: string
  capabilities: ClientCapabilities
  onPaired: () => void
}

export function useTvQrPairing(options: UseTvQrPairingOptions): TvQrPairingState {
  const [mode, setMode] = useState<'qr' | 'manual'>('qr')
  const [qrPayload, setQrPayload] = useState<string | null>(null)
  const [qrAvailable, setQrAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sessionRef = useRef<{ close: () => Promise<void> } | null>(null)

  const listenHost = options.tvPairListen

  useEffect(() => {
    if (mode !== 'qr' || listenHost === undefined) {
      setQrAvailable(false)
      setQrPayload(null)
      return undefined
    }
    let cancelled = false
    const secret = randomTvPairSecret()
    const expiresAtMs = Date.now() + TV_PAIR_TTL_MS
    void (async () => {
      const session = await listenHost.startTvPairListen({
        secret,
        expiresAtMs,
        onPush: async (body) => {
          if (cancelled) {
            return
          }
          setBusy(true)
          setError(null)
          try {
            await pairWithServer({
              baseUrl: body.baseUrl,
              pin: body.pin,
              deviceName: options.deviceName,
              secureFetch: options.platform.secureFetch,
              storage: options.platform.storage,
              capabilities: options.capabilities,
              trustOnFirstUse: true,
            })
            if (!cancelled) {
              options.onPaired()
            }
          } catch (pushError) {
            if (!cancelled) {
              setError(
                pushError instanceof Error ? pushError.message : 'Pairing failed',
              )
            }
          } finally {
            if (!cancelled) {
              setBusy(false)
            }
          }
        },
      })
      if (cancelled) {
        if (session) {
          await session.close()
        }
        return
      }
      if (session === null) {
        setQrAvailable(false)
        setMode('manual')
        return
      }
      sessionRef.current = session
      const payload = buildTvSetupQrPayload({
        listenUrl: session.listenUrl,
        secret,
        deviceName: options.deviceName,
      })
      setQrPayload(encodeQrPairingPayload(payload))
      setQrAvailable(true)
    })()
    return () => {
      cancelled = true
      const session = sessionRef.current
      sessionRef.current = null
      if (session) {
        void session.close()
      }
    }
  }, [
    listenHost,
    mode,
    options.capabilities,
    options.deviceName,
    options.onPaired,
    options.platform.secureFetch,
    options.platform.storage,
  ])

  return useMemo(
    () => ({
      mode,
      qrAvailable,
      qrPayload,
      busy,
      error,
      switchToManual: () => {
        setMode('manual')
        setError(null)
      },
    }),
    [busy, error, mode, qrAvailable, qrPayload],
  )
}