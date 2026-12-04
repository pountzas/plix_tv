import { PlixHttpError } from '../api/types'

export type PairingState = {
  baseUrl: string
  token: string
  deviceId: string
  certSha256: string
} | null

export type StoredPairing = Exclude<PairingState, null>

export type KeyValueStore = {
  getItem: (key: string) => Promise<string | null>
  setItem: (key: string, value: string) => Promise<void>
  deleteItem?: (key: string) => Promise<void>
}

export const PAIRING_KEY = 'plix.pairing'

export async function savePairing(
  state: PairingState,
  store: KeyValueStore,
): Promise<void> {
  if (state === null) {
    if (store.deleteItem) {
      await store.deleteItem(PAIRING_KEY)
    } else {
      await store.setItem(PAIRING_KEY, '')
    }
    return
  }
  await store.setItem(PAIRING_KEY, JSON.stringify(state))
}

export async function loadPairing(store: KeyValueStore): Promise<PairingState> {
  const raw = await store.getItem(PAIRING_KEY)
  if (raw === null || raw === '') {
    return null
  }
  const parsed = JSON.parse(raw) as Partial<Exclude<PairingState, null>>
  if (!parsed.certSha256 || parsed.certSha256.trim() === '' || !parsed.baseUrl?.startsWith('https://')) {
    return null
  }
  return parsed as Exclude<PairingState, null>
}

export const SELECTED_TV_KEY = 'plix.selectedTv'

export async function saveSelectedTv(
  tvId: string,
  store: KeyValueStore,
): Promise<void> {
  await store.setItem(SELECTED_TV_KEY, tvId)
}

export async function loadSelectedTv(store: KeyValueStore): Promise<string | null> {
  const raw = await store.getItem(SELECTED_TV_KEY)
  if (raw === null || raw === '') {
    return null
  }
  return raw
}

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

export async function forgetLocalPairing(store: KeyValueStore): Promise<void> {
  await savePairing(null, store)
  if (store.deleteItem) {
    await store.deleteItem(SELECTED_TV_KEY)
  }
}

function isBenignUnpairHttpError(error: unknown): boolean {
  return error instanceof PlixHttpError && (error.status === 401 || error.status === 404)
}

export async function unpairFromServer(input: {
  deviceId: string
  deleteDevice: (deviceId: string) => Promise<void>
  store: KeyValueStore
}): Promise<void> {
  try {
    await input.deleteDevice(input.deviceId)
  } catch (error) {
    if (isBenignUnpairHttpError(error)) {
      await forgetLocalPairing(input.store)
      return
    }
    throw new UnpairServerError(error)
  }
  await forgetLocalPairing(input.store)
}
