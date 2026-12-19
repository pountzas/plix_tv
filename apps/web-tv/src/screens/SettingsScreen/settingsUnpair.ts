import { PlixHttpError } from '@plix/api'
import type { PlatformStorage } from '../../platform/types'
import { clearLocalPairing } from './settingsPairingStorage'

export class UnpairServerError extends Error {
  readonly httpStatus: number | null

  constructor(cause: unknown) {
    if (cause instanceof PlixHttpError) {
      super(`HTTP ${cause.status}`)
      this.httpStatus = cause.status
    } else {
      const message = cause instanceof Error ? cause.message : 'Unpair failed'
      super(message)
      this.httpStatus = null
    }
    this.name = 'UnpairServerError'
  }
}

function isBenignUnpairHttpError(error: unknown): boolean {
  return error instanceof PlixHttpError && (error.status === 401 || error.status === 404)
}

export async function unpairFromServer(input: {
  deviceId: string
  deleteDevice: (deviceId: string) => Promise<void>
  storage: PlatformStorage
}): Promise<void> {
  try {
    await input.deleteDevice(input.deviceId)
  } catch (error) {
    if (isBenignUnpairHttpError(error)) {
      clearLocalPairing(input.storage)
      return
    }
    throw new UnpairServerError(error)
  }
  clearLocalPairing(input.storage)
}

export { clearLocalPairing } from './settingsPairingStorage'