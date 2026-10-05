export type PairingState = { baseUrl: string; token: string; deviceId: string } | null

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
  return JSON.parse(raw) as Exclude<PairingState, null>
}
