import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { PairScreen } from './PairScreen'

function renderPairScreen(overrides: Partial<Parameters<typeof PairScreen>[0]> = {}) {
  const defaults = {
    serverAddressInput: '192.168.1.5',
    onServerAddressInputChange: vi.fn(),
    deviceNameInput: 'Living room TV',
    onDeviceNameInputChange: vi.fn(),
    pinDigits: '12',
    onPinDigit: vi.fn(),
    onPinBackspace: vi.fn(),
    onPair: vi.fn(),
    onUseGeneratedName: vi.fn(),
    canSubmit: false,
    busy: false,
    error: null,
    serverCardTitle: '192.168.1.5',
    resolvedServerUrl: 'https://192.168.1.5:32400',
    remotePlatform: 'browser' as const,
    onBack: vi.fn(),
  }
  const props = { ...defaults, ...overrides }
  render(<PairScreen {...props} />)
  return props
}

describe('PairScreen', () => {
  test('renders manual server address, name field, and PIN pad', () => {
    renderPairScreen()

    expect(screen.getByTestId('pair-screen')).toHaveAttribute('data-pair-mode', 'manual')
    expect(screen.getByTestId('pair-server-address-input')).toBeInTheDocument()
    expect(screen.getByTestId('pair-device-name-input')).toHaveValue('Living room TV')
    expect(screen.getByTestId('pair-pin-pad')).toBeInTheDocument()
  })

  test('renders QR mode with encoder output', async () => {
    renderPairScreen({
      screenMode: 'qr',
      qrPayload: '{"v":1,"kind":"tv-setup"}',
      onEnterPinMode: vi.fn(),
    })
    expect(screen.getByTestId('pair-screen')).toHaveAttribute('data-pair-mode', 'qr')
    expect(await screen.findByTestId('pair-qr-code')).toBeInTheDocument()
  })

  test('shows pairing error without exposing token text', () => {
    renderPairScreen({
      serverAddressInput: '',
      deviceNameInput: '',
      pinDigits: '',
      error: 'That PIN is wrong',
      serverCardTitle: 'Server',
      resolvedServerUrl: null,
    })

    expect(screen.getByTestId('pair-error')).toHaveTextContent('That PIN is wrong')
    expect(screen.queryByText(/raw-bearer|secret-token/i)).toBeNull()
  })

  test('allows typing in server address without appending PIN digits', () => {
    const onPinDigit = vi.fn()
    const onServerAddressInputChange = vi.fn()
    renderPairScreen({ onPinDigit, onServerAddressInputChange, serverAddressInput: '' })

    const input = screen.getByTestId('pair-server-address-input')
    fireEvent.change(input, { target: { value: '192.168.1.10' } })
    expect(onServerAddressInputChange).toHaveBeenCalledWith('192.168.1.10')

    fireEvent.focus(input)
    fireEvent.keyDown(input, { key: '4', keyCode: 52 })
    expect(onPinDigit).not.toHaveBeenCalled()
  })

  test('does not treat Backspace in server input as platform back', () => {
    const onBack = vi.fn()
    renderPairScreen({ onBack })

    const input = screen.getByTestId('pair-server-address-input')
    fireEvent.focus(input)
    fireEvent.keyDown(input, { key: 'Backspace', keyCode: 8 })
    expect(onBack).not.toHaveBeenCalled()
  })

  test('remote back calls onBack when not editing an input', () => {
    const onBack = vi.fn()
    renderPairScreen({ onBack })

    fireEvent.keyDown(window, { key: 'Escape', keyCode: 27 })
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  test('enter on pair-submit calls onPair when allowed', () => {
    const onPair = vi.fn()
    renderPairScreen({ onPair, canSubmit: true })

    fireEvent.click(screen.getByRole('button', { name: 'Pair' }))
    expect(onPair).toHaveBeenCalledTimes(1)
  })

  test('remote digit appends PIN when focus is outside inputs', () => {
    const onPinDigit = vi.fn()
    renderPairScreen({ onPinDigit })

    fireEvent.keyDown(window, { key: '5', keyCode: 53 })
    expect(onPinDigit).toHaveBeenCalledWith('5')
  })

  test('enter on QR mode calls onEnterPinMode', () => {
    const onEnterPinMode = vi.fn()
    renderPairScreen({
      screenMode: 'qr',
      qrPayload: '{"v":1,"kind":"tv-setup"}',
      onEnterPinMode,
    })

    fireEvent.keyDown(window, { key: 'Enter', keyCode: 13 })
    expect(onEnterPinMode).toHaveBeenCalledTimes(1)
  })

  test('enter on PIN pad key activates digit', () => {
    const onPinDigit = vi.fn()
    renderPairScreen({ onPinDigit })

    for (let step = 0; step < 3; step += 1) {
      fireEvent.keyDown(window, { key: 'ArrowDown', keyCode: 40 })
    }
    fireEvent.keyDown(window, { key: 'Enter', keyCode: 13 })
    expect(onPinDigit).toHaveBeenCalled()
  })
})