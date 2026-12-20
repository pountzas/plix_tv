/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
import React, { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QrScanScreen } from './QrScanScreen'

const requestPermission = vi.fn(async () => ({ granted: true, canAskAgain: true }))
const useCameraPermissions = vi.fn()

vi.mock('expo-camera', () => ({
  CameraView: () => React.createElement('View', { testID: 'camera-view' }),
  useCameraPermissions: () => useCameraPermissions(),
}))

const pairing = {
  baseUrl: 'https://192.168.1.5:32400',
  token: 'tok',
  deviceId: 'phone-1',
  certSha256: 'a'.repeat(64),
}

describe('QrScanScreen', () => {
  beforeEach(() => {
    requestPermission.mockClear()
    useCameraPermissions.mockReset()
  })

  it('shows camera-denied fallback when permission is missing', () => {
    useCameraPermissions.mockReturnValue([
      { granted: false, canAskAgain: true },
      requestPermission,
    ])
    let rendered: TestRenderer.ReactTestRenderer | undefined
    act(() => {
      rendered = TestRenderer.create(
        <QrScanScreen
          mode="tv-setup"
          pairing={pairing}
          onCancel={vi.fn()}
          onTvSetupComplete={vi.fn()}
          onServerPinScanned={vi.fn()}
        />,
      )
    })
    expect(rendered).toBeDefined()
    expect(JSON.stringify(rendered?.toJSON())).toContain('Camera access needed')
  })

  it('shows active scanner when permission is granted', () => {
    useCameraPermissions.mockReturnValue([
      { granted: true, canAskAgain: true },
      requestPermission,
    ])
    let rendered: TestRenderer.ReactTestRenderer | undefined
    act(() => {
      rendered = TestRenderer.create(
        <QrScanScreen
          mode="server-pin"
          pairing={pairing}
          onCancel={vi.fn()}
          onTvSetupComplete={vi.fn()}
          onServerPinScanned={vi.fn()}
        />,
      )
    })
    expect(rendered).toBeDefined()
    expect(JSON.stringify(rendered?.toJSON())).toContain('Scan server PIN QR')
  })
})