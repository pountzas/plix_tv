import { render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { SettingsScreen } from './SettingsScreen'

const baseProps = {
  serverUrl: 'https://192.168.1.9:32400',
  appVersion: '0.1.0',
  hasToken: true,
  deviceId: 'tv-self',
  token: 'super-secret-bearer-token',
  serverInfo: {
    name: 'NIKOS-PC',
    version: '0.4.0',
    apiVersion: '0.3.0-slice3',
  },
  ownDevice: { id: 'tv-self', name: 'Living room TV', kind: 'tv' },
  serverReachable: true,
  playbackSummary: 'Video: h264 · Audio: aac · Containers: mp4',
  unpairBusy: false,
  unpairServerError: false,
  onBack: vi.fn(),
  onUnpair: vi.fn(),
  onForgetOnThisTv: vi.fn(),
  onCategoryChange: vi.fn(),
  category: 'server' as const,
}

describe('SettingsScreen', () => {
  test('never renders the bearer token value', () => {
    render(<SettingsScreen {...baseProps} />)
    expect(screen.queryByText('super-secret-bearer-token')).not.toBeInTheDocument()
    expect(screen.getByText('Saved on this TV')).toBeInTheDocument()
  })

  test('shows server fields on the Server category', () => {
    render(<SettingsScreen {...baseProps} />)
    expect(screen.getByText('NIKOS-PC')).toBeInTheDocument()
    expect(screen.getByText('https://192.168.1.9:32400')).toBeInTheDocument()
    expect(screen.getByText('Living room TV · tv')).toBeInTheDocument()
  })

  test('exposes unpair control', () => {
    render(<SettingsScreen {...baseProps} />)
    expect(screen.getByTestId('settings-unpair')).toBeInTheDocument()
  })
})