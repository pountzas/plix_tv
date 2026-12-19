import type { PairingCompleteRequest } from '@plix/api'

export function buildCompletePairingRequest(
  pin: string,
  deviceName: string,
): PairingCompleteRequest {
  return {
    pin,
    deviceName,
    deviceKind: 'tv',
  }
}