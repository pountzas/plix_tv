import { savePairing, type KeyValueStore } from '../pairing/pairingStore'
import type { PlixClient } from '../api/types'

export class UnpairServerError extends Error {
  constructor(cause?: unknown) {
    const message =
      cause instanceof Error ? cause.message : 'Could not reach the server.'
    super(message)
    this.name = 'UnpairServerError'
  }
}

function httpStatusFromMessage(message: string): number | null {
  const match = /failed: (\d+)/.exec(message)
  if (match === null) {
    return null
  }
  const code = Number(match[1])
  return Number.isFinite(code) ? code : null
}

export async function unpairPhone(
  client: PlixClient,
  deviceId: string,
  store: KeyValueStore,
): Promise<void> {
  try {
    await client.deleteDevice(deviceId)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const code = httpStatusFromMessage(message)
    if (code === 401 || code === 404) {
      await savePairing(null, store)
      return
    }
    throw new UnpairServerError(error)
  }
  await savePairing(null, store)
}

export async function forgetPhoneLocally(store: KeyValueStore): Promise<void> {
  await savePairing(null, store)
}