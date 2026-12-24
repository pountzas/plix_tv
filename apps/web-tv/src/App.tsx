import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { detectCapabilities } from './capabilities/detect'
import type { RemotePlatform } from './keys/remoteKeys'
import { capabilitiesForPairing } from './pairing/capabilitiesForPairing'
import {
  resolveOnCancel,
  resolveOnConfirm,
  suggestedDeviceName,
} from './pairing/deviceNamePolicy'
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
import { type AppRoute, homeNavigationResult } from './appNavigation'
import { usePairedPlayer } from './player/usePairedPlayer'
import { requestPlayback } from './playback/requestPlayback'
import { HomeScreen, usePairedHomeScreen } from './screens/HomeScreen'
import type { HomeNavigationTarget } from './screens/HomeScreen/homeNavigation'
import { MovieDetailScreen } from './screens/MovieDetail'
import { PairScreen } from './screens/PairScreen/PairScreen'
import { useTvQrPairing } from './pairing/tvQr/useTvQrPairing'
import { SettingsRoute } from './screens/SettingsScreen'
import { ShowDetailScreen } from './screens/ShowDetail'
import { plixColors, plixSafeArea } from './theme/tokens'
import './app.css'

const WEB_TV_APP_VERSION = '0.1.0'

type PairedRoute = 'home' | 'settings'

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

type PairedAppShellProps = {
  platform: PlixPlatform
  onUnpaired: () => void
}

function PairedAppShell({ platform, onUnpaired }: PairedAppShellProps) {
  const pairedHome = usePairedHomeScreen(platform)
  const pairingSession = useMemo(
    () => readStoredPairingSession(platform.storage),
    [platform.storage],
  )
  const { playerElement } = usePairedPlayer(
    pairingSession == null
      ? {
          platform,
          baseUrl: '',
          token: '',
          deviceId: '',
          secureFetch: platform.secureFetch,
        }
      : {
          platform,
          baseUrl: pairingSession.baseUrl,
          token: pairingSession.token,
          deviceId: pairingSession.deviceId,
          secureFetch: platform.secureFetch,
        },
  )
  const [pairedRoute, setPairedRoute] = useState<PairedRoute>('home')
  const [detailRoute, setDetailRoute] = useState<AppRoute>({ screen: 'home' })

  useEffect(() => {
    if (pairedHome == null) {
      onUnpaired()
    }
  }, [pairedHome, onUnpaired])

  const handleBackToHome = useCallback(() => {
    setDetailRoute({ screen: 'home' })
  }, [])

  const onNavigate = useCallback(
    (target: HomeNavigationTarget) => {
      if (target.kind === 'settings') {
        setPairedRoute('settings')
        setDetailRoute({ screen: 'home' })
        return
      }
      const result = homeNavigationResult(target)
      if (result.type === 'route') {
        setDetailRoute(result.route)
        setPairedRoute('home')
        return
      }
      if (result.type === 'playback') {
        requestPlayback({
          mediaId: result.mediaId,
          mediaKind: result.mediaKind,
          positionMs: result.positionMs ?? 0,
          title: result.title,
        })
      }
    },
    [],
  )

  if (pairedHome == null || pairingSession == null) {
    return null
  }

  if (playerElement != null) {
    return playerElement
  }

  if (pairedRoute === 'settings') {
    return (
      <SettingsRoute
        serverUrl={pairedHome.baseUrl}
        token={pairedHome.token}
        secureFetch={pairedHome.secureFetch}
        storage={platform.storage}
        appVersion={WEB_TV_APP_VERSION}
        onBack={() => {
          pairedHome.setBrowseTab('home')
          setPairedRoute('home')
        }}
        onUnpaired={onUnpaired}
      />
    )
  }

  if (detailRoute.screen === 'showDetail') {
    return (
      <ShowDetailScreen
        key={detailRoute.showId}
        showId={detailRoute.showId}
        baseUrl={pairedHome.baseUrl}
        token={pairedHome.token}
        secureFetch={pairedHome.secureFetch}
        onBack={handleBackToHome}
      />
    )
  }

  if (detailRoute.screen === 'movieDetail') {
    const movie = pairedHome.movies.find(
      (entry) => entry.id === detailRoute.movieId,
    )
    if (movie == null) {
      return (
        <main style={shellStyle} data-testid="movie-detail-missing">
          <p>Movie not found</p>
          <button type="button" onClick={handleBackToHome}>
            Back
          </button>
        </main>
      )
    }
    return (
      <MovieDetailScreen
        key={movie.id}
        movie={movie}
        baseUrl={pairedHome.baseUrl}
        token={pairedHome.token}
        secureFetch={pairedHome.secureFetch}
        onBack={handleBackToHome}
      />
    )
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
      onNavigate={onNavigate}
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

  const qrPairing = useTvQrPairing({
    platform,
    tvPairListen: platform.tvPairListen,
    deviceName: resolveOnConfirm(
      deviceNameInput,
      suggestedDeviceName(platform.getDeviceName()),
    ),
    capabilities: pairingCapabilities,
    onPaired: () => {
      const stored = readStoredPairingSession(platform.storage)
      if (stored !== null) {
        urlSelection.onPaired(stored.baseUrl)
      }
      setPinEntry(createPinEntryState())
      onPaired()
    },
  })

  const screenBusy = pairingBusy || qrPairing.busy
  const screenError = pairingError ?? qrPairing.error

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
        screenMode={qrPairing.mode === 'qr' && qrPairing.qrAvailable ? 'qr' : 'manual'}
        qrPayload={qrPairing.qrPayload}
        onEnterPinMode={qrPairing.switchToManual}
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
        busy={screenBusy}
        error={screenError}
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

  const handleUnpaired = useMemo(
    () => () => {
      setIsPaired(false)
      setPairedHomeKey((key) => key + 1)
    },
    [],
  )

  function handlePaired() {
    setIsPaired(true)
    setPairedHomeKey((key) => key + 1)
  }

  if (isPaired) {
    return (
      <PairedAppShell
        key={pairedHomeKey}
        platform={platform}
        onUnpaired={handleUnpaired}
      />
    )
  }

  return <PairRoute platform={platform} onPaired={handlePaired} />
}