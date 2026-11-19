import { useState } from 'react'
import { createClient } from './api/client'
import type { PlixClient } from './api/types'
import { MEDIA_SERVER_BASE_URL } from './config/mediaServer'
import { Sidebar } from './shell/Sidebar'
import { useAppViewStore } from './stores/appViewStore'
import { LibrariesView } from './views/LibrariesView'
import { LibraryView } from './views/LibraryView'
import { PlaceholderView } from './views/PlaceholderView'
import { SettingsView } from './views/SettingsView'
import './App.css'

export type AppProps = {
  client?: PlixClient
  onPlay?: (streamUrl: string) => void
  onLanEnabledChange?: (enabled: boolean) => void | Promise<void>
  initialLanEnabled?: boolean
  baseUrl?: string
}

export function App({
  client,
  onPlay,
  onLanEnabledChange,
  initialLanEnabled = false,
  baseUrl = MEDIA_SERVER_BASE_URL,
}: AppProps) {
  const plixClient = client ?? createClient(baseUrl)
  const view = useAppViewStore((state) => state.view)
  const [lanEnabled, setLanEnabled] = useState(initialLanEnabled)

  return (
    <div className="app-shell">
      <Sidebar client={plixClient} baseUrl={baseUrl} />
      <main className="app-main">
        {view === 'movies' ? (
          <LibraryView client={plixClient} baseUrl={baseUrl} onPlay={onPlay} />
        ) : null}
        {view === 'tv-shows' ? (
          <PlaceholderView
            title="TV Shows"
            message="The TV Shows browse grid is coming in a future update."
          />
        ) : null}
        {view === 'libraries' ? (
          <LibrariesView client={plixClient} />
        ) : null}
        {view === 'server-devices' ? (
          <PlaceholderView
            title="Server & devices"
            message="Paired devices and server details are coming in a future update."
          />
        ) : null}
        {view === 'settings' ? (
          <SettingsView
            client={plixClient}
            lanEnabled={lanEnabled}
            onLanEnabledChange={(enabled) => {
              setLanEnabled(enabled)
              void onLanEnabledChange?.(enabled)
            }}
          />
        ) : null}
      </main>
    </div>
  )
}

export default App