import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { buildSettingsContent } from './buildSettingsContent'
import { SettingsScreen } from './SettingsScreen'

const content = buildSettingsContent({
  serverUrl: 'https://192.168.1.9:32400',
  serverInfo: {
    name: 'NIKOS-PC',
    version: '0.4.0',
    apiVersion: '0.3.0-slice3',
  },
  ownDevice: { id: 'tv-self', name: 'Living room TV', kind: 'tv' },
  appVersion: '0.1.0',
  hasToken: true,
  serverReachable: true,
})

const baseProps = {
  content,
  playbackSummary: 'Video: h264 · Audio: aac · Containers: mp4',
  unpairBusy: false,
  unpairServerError: false,
  unpairMessage: null as string | null,
  onBack: vi.fn(),
  onUnpair: vi.fn(),
  onForgetOnThisTv: vi.fn(),
  onCategoryChange: vi.fn(),
  category: 'server' as const,
}

const secretToken = 'super-secret-bearer-token'

describe('SettingsScreen', () => {
  test('never renders the bearer token value', () => {
    render(<SettingsScreen {...baseProps} />)
    expect(screen.queryByText(secretToken)).not.toBeInTheDocument()
    expect(screen.getByText('Saved on this TV')).toBeInTheDocument()
  })

  test('shows server fields on the Server category', () => {
    render(<SettingsScreen {...baseProps} />)
    expect(screen.getByTestId('settings-row-server')).toHaveTextContent('NIKOS-PC')
    expect(screen.getByText('https://192.168.1.9:32400')).toBeInTheDocument()
    expect(screen.getByText('Living room TV · tv')).toBeInTheDocument()
  })

  test('exposes unpair control', () => {
    render(<SettingsScreen {...baseProps} />)
    expect(screen.getByTestId('settings-unpair')).toBeInTheDocument()
  })

  test('Back key calls onBack', () => {
    const onBack = vi.fn()
    render(<SettingsScreen {...baseProps} onBack={onBack} />)
    fireEvent.keyDown(window, { keyCode: 27 })
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  test('D-pad right moves focus from category to unpair action', () => {
    render(<SettingsScreen {...baseProps} />)
    const unpair = screen.getByRole('button', { name: 'Unpair this TV' })
    expect(unpair).toHaveStyle({ transform: 'scale(1)' })
    fireEvent.keyDown(window, { keyCode: 39 })
    expect(unpair).toHaveStyle({ transform: 'scale(1.05)' })
  })

  test('recover focus when unpair server error clears', () => {
    const { rerender } = render(
      <SettingsScreen
        {...baseProps}
        unpairServerError
        unpairMessage="Could not reach the server."
      />,
    )
    fireEvent.keyDown(window, { keyCode: 39 })
    fireEvent.keyDown(window, { keyCode: 40 })
    const forget = screen.getByRole('button', { name: 'Forget on this TV' })
    expect(forget).toHaveStyle({ transform: 'scale(1.05)' })

    rerender(<SettingsScreen {...baseProps} unpairServerError={false} />)
    fireEvent.keyDown(window, { keyCode: 39 })
    expect(screen.queryByRole('button', { name: 'Forget on this TV' })).not.toBeInTheDocument()
    expect(forget).not.toBeInTheDocument()
    const unpair = screen.getByRole('button', { name: 'Unpair this TV' })
    expect(unpair).toHaveStyle({ transform: 'scale(1.05)' })
  })

  test('Enter on Forget on this TV calls onForgetOnThisTv', () => {
    const onForgetOnThisTv = vi.fn()
    render(
      <SettingsScreen
        {...baseProps}
        unpairServerError
        unpairMessage="offline"
        onForgetOnThisTv={onForgetOnThisTv}
      />,
    )
    fireEvent.keyDown(window, { keyCode: 39 })
    fireEvent.keyDown(window, { keyCode: 40 })
    fireEvent.keyDown(window, { keyCode: 13 })
    expect(onForgetOnThisTv).toHaveBeenCalledTimes(1)
  })
})