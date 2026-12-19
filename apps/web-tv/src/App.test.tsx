import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import App from './App'
import { createBrowserPlatform } from './platform/browserPlatform'
import { PLIX_STORAGE_KEYS } from './platform/storageKeys'
import { createMemoryPlatformStorage } from './platform/tests/memoryStorage'

afterEach(() => {
  delete window.__PLIX_PLATFORM__
})

describe('App smoke', () => {
  test('renders pair screen when no stored session', () => {
    render(<App />)
    expect(screen.getByTestId('web-tv-shell')).toBeInTheDocument()
    expect(screen.getByTestId('pair-screen')).toBeInTheDocument()
  })

  test('routes to home when a valid stored session exists', () => {
    const storage = createMemoryPlatformStorage()
    storage.setItem(PLIX_STORAGE_KEYS.pairingBaseUrl, 'https://192.168.1.5:32400')
    storage.setItem(PLIX_STORAGE_KEYS.pairingToken, 'stored-token')
    storage.setItem(PLIX_STORAGE_KEYS.pairingDeviceId, 'dev-1')
    storage.setItem(PLIX_STORAGE_KEYS.pairingCertSha256, 'a'.repeat(64))
    window.__PLIX_PLATFORM__ = {
      ...createBrowserPlatform(),
      storage,
    }

    render(<App />)
    expect(screen.getByTestId('web-tv-shell')).toBeInTheDocument()
    expect(screen.getByText('Plix Web TV')).toBeInTheDocument()
    expect(screen.queryByTestId('pair-screen')).toBeNull()
  })
})