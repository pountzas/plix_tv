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
  const [qrReady, setQrReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sessionRef = useRef<{ close: () => Promise<void> } | null>(null)
  const onPairedRef = useRef(options.onPaired)
  useEffect(() => {
    onPairedRef.current = options.onPaired
  }, [options.onPaired])

  const { platform, tvPairListen: listenHost, deviceName, capabilities } = options
  const qrActive = mode === 'qr' && listenHost !== undefined

  useEffect(() => {
    if (mode !== 'qr') {
      return undefined
    }
    const host = listenHost
    if (host === undefined) {
      return undefined
    }
    const alive = { current: true }
    const secret = randomTvPairSecret()
    const expiresAtMs = Date.now() + TV_PAIR_TTL_MS
    void (async () => {
      const session = await host.startTvPairListen({
        secret,
        expiresAtMs,
        onPush: async (body) => {
          if (!alive.current) {
            return
          }
          setBusy(true)
          setError(null)
          try {
            await pairWithServer({
              baseUrl: body.baseUrl,
              pin: body.pin,
              deviceName,
              secureFetch: platform.secureFetch,
              storage: platform.storage,
              capabilities,
              trustOnFirstUse: true,
              ...(body.certSha256 !== undefined
                ? { expectedPeerCertSha256: body.certSha256 }
                : {}),
            })
            onPairedRef.current()
          } catch (pushError) {
            setError(
              pushError instanceof Error ? pushError.message : 'Pairing failed',
            )
          } finally {
            setBusy(false)
          }
        },
      })
      if (!alive.current) {
        await session?.close()
        return
      }
      if (session === null) {
        setQrReady(false)
        setQrPayload(null)
        setMode('manual')
        return
      }
      sessionRef.current = session
      const payload = buildTvSetupQrPayload({
        listenUrl: session.listenUrl,
        secret,
        deviceName,
      })
      setQrPayload(encodeQrPairingPayload(payload))
      setQrReady(true)
    })()
    return () => {
      alive.current = false
      const session = sessionRef.current
      sessionRef.current = null
      setQrReady(false)
      setQrPayload(null)
      if (session) {
        void session.close()
      }
    }
  }, [
    capabilities,
    deviceName,
    listenHost,
    mode,
    platform.secureFetch,
    platform.storage,
  ])

  const qrAvailable = qrActive && qrReady

  return useMemo(
    () => ({
      mode,
      qrAvailable,
      qrPayload: qrAvailable ? qrPayload : null,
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