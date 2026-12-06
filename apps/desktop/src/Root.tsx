import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useEffect, useState } from 'react'
import { App, type SidecarStartupStatus } from './App.tsx'
import type { PlayOptions } from './lib/playback'

async function handlePlay(streamUrl: string, options?: PlayOptions) {
  const positionMs = options?.positionMs
  const startMs =
    positionMs != null && positionMs > 0 ? positionMs : undefined
  try {
    await invoke('player_load', {
      url: streamUrl,
      startMs: startMs ?? null,
    })
  } catch (error) {
    console.error('player_load failed', error)
    throw error
  }
}

async function handleLanEnabledChange(enabled: boolean): Promise<void> {
  await invoke('set_lan_enabled', { enabled })
}

export function Root() {
  const [initialLanEnabled, setInitialLanEnabled] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    void invoke<boolean>('get_lan_enabled')
      .then((enabled) => {
        setInitialLanEnabled(enabled)
      })
      .catch(() => {
        setInitialLanEnabled(false)
      })
      .finally(() => {
        setReady(true)
      })
  }, [])

  if (!ready) {
    return null
  }

  return (
    <App
      onPlay={handlePlay}
      onLanEnabledChange={handleLanEnabledChange}
      resolveLanEnabled={() => invoke<boolean>('get_lan_enabled')}
      initialLanEnabled={initialLanEnabled}
      resolveLanAddress={() => invoke<string | null>('get_lan_address')}
      resolveAppPaths={() => invoke('get_app_paths')}
      resolveAppVersion={() => invoke<string>('get_desktop_app_version')}
      resolveTmdbConfigured={() =>
        invoke<boolean>('is_tmdb_api_key_configured')
      }
      onOpenLogFolder={() => invoke('open_log_folder')}
      resolveSidecarStartup={() =>
        invoke<SidecarStartupStatus>('get_sidecar_startup')
      }
      subscribeSidecarStartup={(listener) => {
        let disposed = false
        let unlisten: (() => void) | undefined
        void listen<SidecarStartupStatus>('sidecar-startup', (event) => {
          if (!disposed) {
            listener(event.payload)
          }
        }).then((stop) => {
          unlisten = stop
          if (disposed) {
            stop()
          }
        })
        return () => {
          disposed = true
          unlisten?.()
        }
      }}
      onRetrySidecarStartup={() => invoke('retry_sidecar_startup')}
    />
  )
}