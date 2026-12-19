import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { detectCapabilities } from './capabilities/detect'
import { FocusableTile } from './components/FocusableTile'
import { subscribeDeviceEvents } from './events/subscribe'
import { findNextFocus, type FocusRect } from './focus/spatial'
import { mapKeyCode as mapRemoteKey, type RemotePlatform } from './keys/remoteKeys'
import { capabilitiesForPairing } from './pairing/capabilitiesForPairing'
import {
  resolveOnCancel,
  resolveOnConfirm,
  suggestedDeviceName,
} from './pairing/deviceNamePolicy'
import { buildDeviceEventsPollUrl, buildDeviceEventsUrl } from './pairing/deviceEventUrls'
import { pairingNameSuffix } from './pairing/pairingNameSuffix'
import {
  appendPinDigit,
  createPinEntryState,
  pinBackspace,
  pinCanSubmit,
  type PinEntryState,
} from './pairing/pinEntryState'
import { pairWithServer } from './pairing/pairWithServer'
import { buildHttpsServerBaseUrl, serverCardLabel } from './pairing/serverAddress'
import { ServerUrlSelection } from './pairing/serverUrlSelection'
import { readStoredPairingSession, type StoredPairingSession } from './pairing/storedPairingSession'
import { createBrowserPlatform } from './platform/browserPlatform'
import type { PlixPlatform } from './platform/types'
import { PairScreen } from './screens/PairScreen/PairScreen'
import { plixColors, plixSafeArea } from './theme/tokens'
import './app.css'

const HOME_TILES = [
  { id: 'home', label: 'Home (placeholder)' },
  { id: 'settings', label: 'Settings (placeholder)' },
] as const

const shellStyle: CSSProperties = {
  width: 1920,
  height: 1080,
  boxSizing: 'border-box',
  padding: `${plixSafeArea.vertical}px ${plixSafeArea.horizontal}px`,
  backgroundColor: plixColors.background,
  color: plixColors.textPrimary,
  fontFamily: 'system-ui, sans-serif',
  overflow: 'hidden',
}

function resolvePlatform(): PlixPlatform {
  if (typeof window !== 'undefined' && window.__PLIX_PLATFORM__) {
    return window.__PLIX_PLATFORM__
  }
  return createBrowserPlatform()
}

function remoteKeyPlatform(): RemotePlatform {
  return typeof window !== 'undefined' && window.tizen ? 'tizen' : 'browser'
}

function resolveFetchUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') {
    return input
  }
  if (input instanceof URL) {
    return input.href
  }
  return input.url
}

function createAuthFetch(
  platform: PlixPlatform,
  token: string,
): typeof fetch {
  return (input, init) => {
    const url = resolveFetchUrl(input)
    const headers = new Headers(init?.headers)
    headers.set('Authorization', `Bearer ${token}`)
    return platform.secureFetch({ url, ...init, headers })
  }
}

type AppRoute = 'pair' | 'home'

export default function App() {
  const platform = useMemo(() => resolvePlatform(), [])
  const initialSession = useMemo(
    () => readStoredPairingSession(platform.storage),
    [platform.storage],
  )
  const [route, setRoute] = useState<AppRoute>(initialSession ? 'home' : 'pair')
  const [session, setSession] = useState<StoredPairingSession | null>(initialSession)
  const urlSelection = useMemo(
    () => new ServerUrlSelection(initialSession?.baseUrl ?? ''),
    [initialSession?.baseUrl],
  )
  const [serverAddressInput, setServerAddressInput] = useState(
    initialSession?.baseUrl.replace(/^https:\/\//, '') ?? '',
  )
  const [deviceNameInput, setDeviceNameInput] = useState(() =>
    suggestedDeviceName(platform.getDeviceName()),
  )
  const [pinEntry, setPinEntry] = useState<PinEntryState>(createPinEntryState)
  const [pairingBusy, setPairingBusy] = useState(false)
  const [pairingError, setPairingError] = useState<string | null>(null)
  const nameSuffix = useMemo(() => pairingNameSuffix(), [])
  const resolvedServerUrl = useMemo(
    () => buildHttpsServerBaseUrl(serverAddressInput),
    [serverAddressInput],
  )
  const codecSummary = useMemo(() => {
    const video = document.createElement('video')
    const caps = detectCapabilities({
      canPlayType: video.canPlayType.bind(video),
    })
    return `${caps.video.join(', ')} / ${caps.audio.join(', ')}`
  }, [])
  const pairingCapabilities = useMemo(() => {
    const video = document.createElement('video')
    return capabilitiesForPairing(
      detectCapabilities({
        canPlayType: video.canPlayType.bind(video),
      }),
    )
  }, [])

  const [homeFocusedId, setHomeFocusedId] = useState<string>(HOME_TILES[0].id)
  const [activatedId, setActivatedId] = useState<string | null>(null)

  useEffect(() => {
    platform.registerPlatformKeys()
  }, [platform])

  useEffect(() => {
    if (route !== 'home' || session === null) {
      return
    }
    const subscription = subscribeDeviceEvents({
      eventSourceUrl: buildDeviceEventsUrl(session.baseUrl, session.deviceId),
      pollUrl: buildDeviceEventsPollUrl(session.baseUrl, session.deviceId),
      eventSourceCtor: null,
      fetchImpl: createAuthFetch(platform, session.token),
      onEvent: () => {},
    })
    return () => {
      subscription.stop()
    }
  }, [platform, route, session])

  useEffect(() => {
    if (route !== 'home') {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- web TV remote APIs
      const mapped = mapRemoteKey(remoteKeyPlatform(), event.keyCode)
      if (!mapped) {
        return
      }
      event.preventDefault()
      if (mapped.action === 'enter') {
        setActivatedId(homeFocusedId)
        return
      }
      if (mapped.action === 'digit') {
        return
      }
      if (
        mapped.action === 'left' ||
        mapped.action === 'right' ||
        mapped.action === 'up' ||
        mapped.action === 'down'
      ) {
        const nodes: FocusRect[] = HOME_TILES.map((tile, index) => ({
          id: tile.id,
          x: index * 320,
          y: 0,
          width: 280,
          height: 80,
        }))
        const next = findNextFocus(nodes, homeFocusedId, mapped.action)
        if (next) {
          setHomeFocusedId(next)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [homeFocusedId, route])

  const canSubmitPairing =
    pinCanSubmit(pinEntry) && resolvedServerUrl !== null && !pairingBusy

  async function runPairing(deviceName: string) {
    if (resolvedServerUrl === null || !pinCanSubmit(pinEntry)) {
      return
    }
    urlSelection.beginPairing()
    setPairingBusy(true)
    setPairingError(null)
    try {
      await pairWithServer({
        baseUrl: resolvedServerUrl,
        pin: pinEntry.digits,
        deviceName,
        secureFetch: platform.secureFetch,
        storage: platform.storage,
        capabilities: pairingCapabilities,
      })
      const stored = readStoredPairingSession(platform.storage)
      if (stored === null) {
        throw new Error('Pairing storage incomplete')
      }
      urlSelection.onPaired(stored.baseUrl)
      setSession(stored)
      setRoute('home')
      setPinEntry(createPinEntryState())
    } catch (error) {
      urlSelection.pairingFailed()
      setPinEntry(createPinEntryState())
      setPairingError(error instanceof Error ? error.message : 'Pairing failed')
    } finally {
      setPairingBusy(false)
    }
  }

  if (route === 'pair') {
    return (
      <main style={shellStyle} data-testid="web-tv-shell">
        <PairScreen
          serverAddressInput={serverAddressInput}
          onServerAddressInputChange={(value) => {
            urlSelection.onManual(value)
            setServerAddressInput(value)
            setPairingError(null)
          }}
          deviceNameInput={deviceNameInput}
          onDeviceNameInputChange={(value) => {
            setDeviceNameInput(value)
            setPairingError(null)
          }}
          pinDigits={pinEntry.digits}
          onPinDigit={(digit) => {
            setPinEntry((state) => appendPinDigit(state, digit))
            setPairingError(null)
          }}
          onPinBackspace={() => {
            setPinEntry((state) => pinBackspace(state))
            setPairingError(null)
          }}
          onPair={() => {
            void runPairing(
              resolveOnConfirm(deviceNameInput, suggestedDeviceName(platform.getDeviceName())),
            )
          }}
          onUseGeneratedName={() => {
            const generated = resolveOnCancel(platform.getDeviceName(), nameSuffix)
            setDeviceNameInput(generated)
            void runPairing(generated)
          }}
          canSubmit={canSubmitPairing}
          busy={pairingBusy}
          error={pairingError}
          serverCardTitle={serverCardLabel(
            resolvedServerUrl ?? serverAddressInput,
            urlSelection.discoveredName,
          )}
          resolvedServerUrl={resolvedServerUrl}
          remotePlatform={remoteKeyPlatform()}
          onBack={() => {
            platform.exitApp()
          }}
        />
      </main>
    )
  }

  const status =
    activatedId === null
      ? `Paired · Codecs: ${codecSummary} @ ${session?.deviceId ?? 'device'}`
      : `Activated ${activatedId}`

  return (
    <main style={shellStyle} data-testid="web-tv-shell">
      <h1 style={{ marginTop: 0 }}>Plix Web TV</h1>
      <p data-testid="web-tv-status">{status}</p>
      <div>
        {HOME_TILES.map((tile) => (
          <FocusableTile
            key={tile.id}
            id={tile.id}
            label={tile.label}
            focused={tile.id === homeFocusedId}
            onActivate={() => {
              setActivatedId(tile.id)
            }}
          />
        ))}
      </div>
    </main>
  )
}