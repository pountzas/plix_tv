import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { ServerPinQr } from './ServerPinQr'

describe('ServerPinQr', () => {
  test('renders QR with LAN base URL', async () => {
    render(
      <ServerPinQr
        lanBaseUrl="https://192.168.1.5:32400"
        pin="123456"
      />,
    )
    expect(await screen.findByTestId('server-pin-qr')).toBeInTheDocument()
    expect(screen.getByText('https://192.168.1.5:32400')).toBeInTheDocument()
  })
})