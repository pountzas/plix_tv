import { invoke } from '@tauri-apps/api/core'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import { App } from './App.tsx'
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

function Root() {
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
      initialLanEnabled={initialLanEnabled}
    />
  )
}

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Root />
    </QueryClientProvider>
  </StrictMode>,
)
