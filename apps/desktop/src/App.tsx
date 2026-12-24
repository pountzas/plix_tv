import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from './api/client'
import type { PlixClient } from './api/types'
import { invokeErrorMessage } from './lib/invokeErrorMessage'
import type { PlayOptions } from './lib/playback'
import { MEDIA_SERVER_BASE_URL } from './config/mediaServer'
import { Sidebar } from './shell/Sidebar'
import { useAppViewStore } from './stores/appViewStore'
import { LibrariesView } from './views/LibrariesView'
import { LibraryView } from './views/LibraryView'
import { ServerDevicesView } from './views/ServerDevicesView'
import type { AppPathsDto } from './views/SettingsView'
import { SettingsView } from './views/SettingsView'
import { MemoriesView } from './views/MemoriesView'
import { ShowsView } from './views/ShowsView'
import { shouldHideGreekFreeTvSection } from './api/officialPagePlayback'
import { useWatchOnPreferencesStore } from './stores/watchOnPreferencesStore'
import { GreekFreeTvView } from './views/GreekFreeTvView'
import './App.css'

export type SidecarStartupPhase =
  | 'starting'
  | 'ready_managed'
  | 'ready_external'
  | 'failed'

export type SidecarStartupStatus = {
  phase: SidecarStartupPhase
  detail?: string | null
}

export type AppProps = {
  client?: PlixClient
  onPlay?: (streamUrl: string, options?: PlayOptions) => void | Promise<void>
  onLanEnabledChange?: (enabled: boolean) => void | Promise<void>
  resolveLanEnabled?: () => Promise<boolean>
  initialLanEnabled?: boolean
  baseUrl?: string
  resolveLanAddress?: () => Promise<string | null>
  resolveAppPaths?: () => Promise<AppPathsDto>
  resolveAppVersion?: () => Promise<string>
  resolveTmdbConfigured?: () => Promise<boolean>
  onOpenLogFolder?: () => Promise<void>
  resolveSidecarStartup?: () => Promise<SidecarStartupStatus>
  subscribeSidecarStartup?: (
    listener: (status: SidecarStartupStatus) => void,
  ) => () => void
  onRetrySidecarStartup?: () => void | Promise<void>
}

export function App({
  client,
  onPlay,
  onLanEnabledChange,
  resolveLanEnabled,
  initialLanEnabled = false,
  baseUrl = MEDIA_SERVER_BASE_URL,
  resolveLanAddress,
  resolveAppPaths,
  resolveAppVersion,
  resolveTmdbConfigured,
  onOpenLogFolder,
  resolveSidecarStartup,
  subscribeSidecarStartup,
  onRetrySidecarStartup,
}: AppProps) {
  const plixClient = client ?? createClient(baseUrl)
  const view = useAppViewStore((state) => state.view)
  const watchRegion = useWatchOnPreferencesStore((state) => state.prefs.region)
  const showGreekFreeTvView =
    view === 'greek-free-tv' && !shouldHideGreekFreeTvSection(watchRegion)
  const [lanEnabled, setLanEnabled] = useState(initialLanEnabled)
  const [lanChangePending, setLanChangePending] = useState(false)
  const [lanAddress, setLanAddress] = useState<string | null>(null)
  const [lanChangeError, setLanChangeError] = useState<string | null>(null)
  const confirmedLanEnabledRef = useRef(initialLanEnabled)
  const [sidecarStartup, setSidecarStartup] = useState<SidecarStartupStatus | null>(
    null,
  )

  const applySidecarStartup = useCallback((status: SidecarStartupStatus) => {
    setSidecarStartup(status)
  }, [])

  useEffect(() => {
    if (resolveSidecarStartup == null) {
      return
    }
    let active = true
    void resolveSidecarStartup().then((status) => {
      if (active) {
        applySidecarStartup(status)
      }
    })
    return () => {
      active = false
    }
  }, [applySidecarStartup, resolveSidecarStartup])

  useEffect(() => {
    if (subscribeSidecarStartup == null) {
      return
    }
    return subscribeSidecarStartup(applySidecarStartup)
  }, [applySidecarStartup, subscribeSidecarStartup])

  useEffect(() => {
    if (!lanEnabled || resolveLanAddress == null) {
      return
    }
    let active = true
    void resolveLanAddress()
      .then((address) => {
        if (active) {
          setLanAddress(address)
        }
      })
      .catch(() => {
        if (active) {
          setLanAddress(null)
        }
      })
    return () => {
      active = false
    }
  }, [lanEnabled, resolveLanAddress])

  const showSidecarFailed =
    sidecarStartup?.phase === 'failed' && onRetrySidecarStartup != null

  return (
    <div className="app-shell">
      <Sidebar client={plixClient} baseUrl={baseUrl} />
      <main className="app-main">
        {showSidecarFailed ? (
          <div
            className="sidecar-startup-banner"
            role="alert"
            aria-live="polite"
          >
            <p>
              Media server failed to start
              {sidecarStartup.detail != null && sidecarStartup.detail !== ''
                ? `: ${sidecarStartup.detail}`
                : '.'}
            </p>
            <button
              type="button"
              className="sidecar-startup-retry"
              onClick={() => {
                void onRetrySidecarStartup()
              }}
            >
              Retry
            </button>
          </div>
        ) : null}
        {view === 'movies' ? (
          <LibraryView
            client={plixClient}
            baseUrl={baseUrl}
            onPlay={onPlay}
          />
        ) : null}
        {view === 'tv-shows' ? (
          <ShowsView
            client={plixClient}
            baseUrl={baseUrl}
            onPlay={onPlay}
          />
        ) : null}
        {showGreekFreeTvView ? (
          <GreekFreeTvView client={plixClient} baseUrl={baseUrl} />
        ) : null}
        {view === 'memories' ? (
          <MemoriesView
            client={plixClient}
            baseUrl={baseUrl}
            onPlay={onPlay}
          />
        ) : null}
        {view === 'libraries' ? (
          <LibrariesView client={plixClient} />
        ) : null}
        {view === 'server-devices' ? (
          <ServerDevicesView
            client={plixClient}
            baseUrl={baseUrl}
            lanEnabled={lanEnabled}
            lanAddress={lanEnabled ? lanAddress : null}
            lanToggleDisabled={
              sidecarStartup?.phase === 'starting' || lanChangePending
            }
            lanChangeError={lanChangeError}
            onLanEnabledChange={(enabled) => {
              setLanChangeError(null)
              setLanEnabled(enabled)
              if (!enabled) {
                setLanAddress(null)
              }
              setLanChangePending(true)
              void new Promise<void>((resolve) => {
                resolve(onLanEnabledChange?.(enabled))
              })
                .then(() => {
                  confirmedLanEnabledRef.current = enabled
                })
                .catch((error: unknown) => {
                  setLanChangeError(
                    invokeErrorMessage(error, 'Could not update LAN mode'),
                  )
                  return Promise.resolve(resolveLanEnabled?.())
                    .then((effective) => {
                      if (typeof effective === 'boolean') {
                        confirmedLanEnabledRef.current = effective
                        setLanEnabled(effective)
                        if (!effective) {
                          setLanAddress(null)
                        }
                        return
                      }
                      setLanEnabled(confirmedLanEnabledRef.current)
                    })
                    .catch(() => {
                      setLanEnabled(confirmedLanEnabledRef.current)
                    })
                })
                .finally(() => {
                  setLanChangePending(false)
                })
            }}
          />
        ) : null}
        {view === 'settings' &&
        resolveAppPaths != null &&
        resolveAppVersion != null &&
        resolveTmdbConfigured != null &&
        onOpenLogFolder != null ? (
          <SettingsView
            client={plixClient}
            resolveAppPaths={resolveAppPaths}
            resolveAppVersion={resolveAppVersion}
            resolveTmdbConfigured={resolveTmdbConfigured}
            onOpenLogFolder={onOpenLogFolder}
          />
        ) : null}
      </main>
    </div>
  )
}

export default App