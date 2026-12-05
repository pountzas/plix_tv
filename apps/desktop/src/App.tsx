import { useEffect, useState } from 'react'
import { createClient } from './api/client'
import type { PlixClient } from './api/types'
import type { PlayOptions } from './lib/playback'
import { MEDIA_SERVER_BASE_URL } from './config/mediaServer'
import { Sidebar } from './shell/Sidebar'
import { useAppViewStore } from './stores/appViewStore'
import { LibrariesView } from './views/LibrariesView'
import { LibraryView } from './views/LibraryView'
import { ServerDevicesView } from './views/ServerDevicesView'
import type { AppPathsDto } from './views/SettingsView'
import { SettingsView } from './views/SettingsView'
import { ShowsView } from './views/ShowsView'
import './App.css'

export type AppProps = {
  client?: PlixClient
  onPlay?: (streamUrl: string, options?: PlayOptions) => void | Promise<void>
  onLanEnabledChange?: (enabled: boolean) => void | Promise<void>
  initialLanEnabled?: boolean
  baseUrl?: string
  resolveLanAddress?: () => Promise<string | null>
  resolveAppPaths?: () => Promise<AppPathsDto>
  resolveAppVersion?: () => Promise<string>
  resolveTmdbConfigured?: () => Promise<boolean>
  onOpenLogFolder?: () => Promise<void>
}

export function App({
  client,
  onPlay,
  onLanEnabledChange,
  initialLanEnabled = false,
  baseUrl = MEDIA_SERVER_BASE_URL,
  resolveLanAddress,
  resolveAppPaths,
  resolveAppVersion,
  resolveTmdbConfigured,
  onOpenLogFolder,
}: AppProps) {
  const plixClient = client ?? createClient(baseUrl)
  const view = useAppViewStore((state) => state.view)
  const [lanEnabled, setLanEnabled] = useState(initialLanEnabled)
  const [lanAddress, setLanAddress] = useState<string | null>(null)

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

  return (
    <div className="app-shell">
      <Sidebar client={plixClient} baseUrl={baseUrl} />
      <main className="app-main">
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
        {view === 'libraries' ? (
          <LibrariesView client={plixClient} />
        ) : null}
        {view === 'server-devices' ? (
          <ServerDevicesView
            client={plixClient}
            baseUrl={baseUrl}
            lanEnabled={lanEnabled}
            lanAddress={lanEnabled ? lanAddress : null}
            onLanEnabledChange={(enabled) => {
              setLanEnabled(enabled)
              if (!enabled) {
                setLanAddress(null)
              }
              void onLanEnabledChange?.(enabled)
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