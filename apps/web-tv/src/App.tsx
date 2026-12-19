import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { detectCapabilities } from './capabilities/detect'
import { subscribeDeviceEvents } from './events/subscribe'
import type { RemotePlatform } from './keys/remoteKeys'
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
import { readStoredPairingSession } from './pairing/storedPairingSession'
import { createBrowserPlatform } from './platform/browserPlatform'
import type { PlixPlatform } from './platform/types'
import { HomeScreen, usePairedHomeScreen } from './screens/HomeScreen'
import { PairScreen } from './screens/PairScreen/PairScreen'
import { plixColors, plixSafeArea } from './theme/tokens'
import './app.css'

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

function PairedHomeContainer({ platform }: { platform: PlixPlatform }) {
  const pairedHome = usePairedHomeScreen(platform)
  if (pairedHome == null) {
    return null
  }
  return (
    <HomeScreen
      browseTab={pairedHome.browseTab}
      onBrowseTabChange={pairedHome.setBrowseTab}
      movies={pairedHome.movies}
      shows={pairedHome.shows}
      continueWatching={pairedHome.continueWatching}
      baseUrl={pairedHome.baseUrl}
      token={pairedHome.token}
      secureFetch={pairedHome.secureFetch}
      statusMessage={pairedHome.statusMessage}
      onNavigate={pairedHome.onNavigate}
    />
  )
}

type PairRouteProps = {
  platform: PlixPlatform
  onPaired: () => void
}

function PairRoute({ platform, onPaired }: PairRouteProps) {
  const urlSelection = useMemo(() => new ServerUrlSelection(''), [])
  const [serverAddressInput, setServerAddressInput] = useState('')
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
  const pairingCapabilities = useMemo(() => {
    const video = document.createElement('video')
    return capabilitiesForPairing(
      detectCapabilities({
        canPlayType: video.canPlayType.bind(video),
      }),
    )
  }, [])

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
      setPinEntry(createPinEntryState())
      onPaired()
    } catch (error) {
      urlSelection.pairingFailed()
      setPinEntry(createPinEntryState())
      setPairingError(error instanceof Error ? error.message : 'Pairing failed')
    } finally {
      setPairingBusy(false)
    }
  }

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

export default function App() {
  const platform = useMemo(() => resolvePlatform(), [])
  const initialSession = useMemo(
    () => readStoredPairingSession(platform.storage),
    [platform.storage],
  )
  const [isPaired, setIsPaired] = useState(initialSession != null)
  const [pairedHomeKey, setPairedHomeKey] = useState(0)

  useEffect(() => {
    platform.registerPlatformKeys()
  }, [platform])

  useEffect(() => {
    if (!isPaired) {
      return
    }
    const session = readStoredPairingSession(platform.storage)
    if (session == null) {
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
  }, [isPaired, pairedHomeKey, platform])

  function handlePaired() {
    setIsPaired(true)
    setPairedHomeKey((key) => key + 1)
  }

  if (isPaired) {
    return <PairedHomeContainer key={pairedHomeKey} platform={platform} />
  }

  return <PairRoute platform={platform} onPaired={handlePaired} />
}