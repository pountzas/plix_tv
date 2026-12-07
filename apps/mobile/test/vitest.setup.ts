import { vi } from 'vitest'

;(globalThis as { __DEV__?: boolean }).__DEV__ = false

const openURL = vi.fn(async () => undefined)
const getItemAsync = vi.fn(async () => null)

vi.mock('expo-linking', () => ({
  openURL: (...args: [string]) => openURL(...args),
}))

export { getItemAsync, openURL }

vi.mock('expo-secure-store', () => ({
  getItemAsync: (...args: [string]) => getItemAsync(...args),
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}))