import { buildServerPinQrPayload, encodeQrPairingPayload } from '@plix/api'
import { render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import QRCode from 'qrcode'
import { ServerPinQr } from './ServerPinQr'

vi.mock('qrcode', () => ({
  default: {
    toString: vi.fn(async () => '<svg />'),
  },
}))

describe('ServerPinQr', () => {
  test('renders QR with LAN base URL', async () => {
    const lanBaseUrl = 'https://192.168.1.5:32400'
    const pin = '123456'
  const expectedPayload = encodeQrPairingPayload(
      buildServerPinQrPayload({ baseUrl: lanBaseUrl, pin }),
    )

    render(<ServerPinQr lanBaseUrl={lanBaseUrl} pin={pin} />)

    expect(await screen.findByTestId('server-pin-qr')).toBeInTheDocument()
    expect(screen.getByText(lanBaseUrl)).toBeInTheDocument()
    expect(QRCode.toString).toHaveBeenCalledWith(
      expectedPayload,
      expect.objectContaining({ type: 'svg' }),
    )
  })
})