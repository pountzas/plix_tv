import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import { Root } from './Root.tsx'

const queryClient = new QueryClient()

const rootEl = document.getElementById('root')
if (rootEl == null) {
  throw new Error('Missing #root element')
}

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Root />
    </QueryClientProvider>
  </StrictMode>,
)