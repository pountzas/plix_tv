import { invoke } from '@tauri-apps/api/core'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import { App } from './App.tsx'

function handlePlay(streamUrl: string) {
  void invoke('player_load', { url: streamUrl })
}

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App onPlay={handlePlay} />
    </QueryClientProvider>
  </StrictMode>,
)
