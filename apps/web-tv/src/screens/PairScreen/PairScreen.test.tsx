import { render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { PairScreen } from './PairScreen'

describe('PairScreen', () => {
  test('renders manual server address, name field, and hidden QR hook', () => {
    render(
      <PairScreen
        serverAddressInput="192.168.1.5"
        onServerAddressInputChange={() => {}}
        deviceNameInput="Living room TV"
        onDeviceNameInputChange={() => {}}
        pinDigits="12"
        onPinDigit={() => {}}
        onPinBackspace={() => {}}
        onPair={() => {}}
        onUseGeneratedName={() => {}}
        canSubmit={false}
        busy={false}
        error={null}
        serverCardTitle="192.168.1.5"
        resolvedServerUrl="https://192.168.1.5:32400"
        remotePlatform="browser"
        onBack={vi.fn()}
      />,
    )

    expect(screen.getByTestId('pair-screen')).toBeInTheDocument()
    expect(screen.getByTestId('pair-server-address-input')).toBeInTheDocument()
    expect(screen.getByTestId('pair-device-name-input')).toHaveValue('Living room TV')
    expect(screen.getByTestId('pair-pin-pad')).toBeInTheDocument()
    expect(screen.getByTestId('pair-qr-hook')).not.toBeVisible()
  })

  test('shows pairing error without exposing token text', () => {
    render(
      <PairScreen
        serverAddressInput=""
        onServerAddressInputChange={() => {}}
        deviceNameInput=""
        onDeviceNameInputChange={() => {}}
        pinDigits=""
        onPinDigit={() => {}}
        onPinBackspace={() => {}}
        onPair={() => {}}
        onUseGeneratedName={() => {}}
        canSubmit={false}
        busy={false}
        error="That PIN is wrong"
        serverCardTitle="Server"
        resolvedServerUrl={null}
        remotePlatform="browser"
        onBack={vi.fn()}
      />,
    )

    expect(screen.getByTestId('pair-error')).toHaveTextContent('That PIN is wrong')
    expect(screen.queryByText(/raw-bearer|secret-token/i)).toBeNull()
  })
})